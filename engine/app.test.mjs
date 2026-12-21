// Run after a build: node --test engine/app.test.mjs
// Loads the script inlined in quiz.html into node:vm with a stubbed DOM and localStorage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, cpSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import * as cardsMjs from "./cards.mjs";
import { validateCode } from "./validate-code.mjs";
import { validateWhy } from "./option-notes.mjs";
import worker from "./worker.mjs";
import { renderMarkdown } from "./markdown.mjs";
import { parseDiagram, renderDiagram } from "./diagram.mjs";

import { ROOT, loadExam } from "./exam.mjs";
import { makeFixtureRoot, runEngine } from "./testkit.mjs";
const dir = path.dirname(fileURLToPath(import.meta.url));   // engine/
const EXAM = loadExam(process.env.EXAM || "ai103");
// the parsers take the exam's config for their sections and minimums
const { parseFinalWeek } = cardsMjs;
const parseCards = (tables, readme) => cardsMjs.parseCards(tables, readme, EXAM);
const parseTraps = md => cardsMjs.parseTraps(md, EXAM);
const parseLabs = md => cardsMjs.parseLabs(md, EXAM);
const exam = EXAM.dir, gen = EXAM.generatedDir, site = EXAM.siteDir;
const html = readFileSync(path.join(site, "quiz.html"), "utf8");
/* Bank-size facts come from the data, so adding questions never breaks the tests that count them. */
const bank = JSON.parse(readFileSync(path.join(gen, "questions.json"), "utf8")).questions;
const BANK = bank.length;
const CARD_COUNT = JSON.parse(readFileSync(path.join(gen, "questions.json"), "utf8")).cards.length;   // recall cards come from the decision tables, so the count moves when rows are added
const SKILLS = new Set(bank.map(q => q.domain + "|" + q.skill)).size;
const byDomainCount = d => bank.filter(q => q.domain === d).length;
const TARGET = Math.ceil(BANK / 10);   // a 17-day plan: everything unseen over the 10 days before day -7
const scriptOf = h => h.slice(h.indexOf("<script>", h.indexOf("</style>")) + "<script>".length, h.lastIndexOf("</script>"));
const script = scriptOf(html);

const stubEl = () => ({
  dataset: {}, style: {}, textContent: "", innerHTML: "", hidden: false, open: false,
  listeners: {},
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
  click() { return Promise.all((this.listeners.click ?? []).map(fn => fn({ target: this }))); },
  setAttribute() {}, removeAttribute() {}, focus() { this.focused = true; }, select() {}, setSelectionRange() {},
  closest() { return this; },
  getBoundingClientRect: () => ({ top: 0, bottom: 0 }), scrollIntoView() {}, close() {}, showModal() {},
});

/* A fresh app per test. `store` seeds localStorage; `run` evaluates inside the app's scope. `opts.page` is the path of another built quiz.html to load (default: the AI-103 build). */
function load(store = {}, opts = {}) {
  const data = new Map(Object.entries(store));
  const els = new Map();
  const docListeners = {};
  const document = {
    documentElement: { dataset: {} },
    querySelector: sel => {
      if (sel === "dialog[open]") return opts.dialogOpen ? {} : null;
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
      setItem: (k, v) => {
        if (opts.failProgressWrite && k === "ai103.progress.v1") throw new Error("quota");
        data.set(k, String(v));
      },
      removeItem: k => data.delete(k),
    },
    navigator: {
      userAgent: opts.userAgent ?? "",
      standalone: opts.standalone === true,
      maxTouchPoints: opts.maxTouchPoints ?? 0,
      onLine: opts.onLine !== false
    },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    console, Blob: class {}, URL: { createObjectURL: () => "", revokeObjectURL() {} },
    crypto: webcrypto,
    fetch: opts.fetch ?? (async () => { throw new Error("fetch not stubbed"); }),
  };
  if (opts.speech) Object.assign(sandbox, opts.speech);   // speechSynthesis and its utterance class, for Listen
  const winListeners = {};
  sandbox.window = {
    addEventListener(type, fn) { (winListeners[type] ??= []).push(fn); },
    scrollTo() {}, innerHeight: 800, isSecureContext: opts.insecure !== true
  };
  if (opts.displayMode) {
    sandbox.window.matchMedia = q => ({
      matches: q.includes("display-mode") && opts.displayMode === "standalone",
      addEventListener() {}
    });
  }
  const swListeners = {};
  if (opts.file || opts.hash !== undefined || opts.swController) {
    sandbox.location = {
      protocol: opts.file ? "file:" : "https:",
      hash: opts.hash ?? "",
      reload() { swListeners.reloaded = true; }
    };
  }
  if (opts.swController) {
    sandbox.navigator.serviceWorker = {
      controller: {},
      ready: Promise.resolve(),
      register: async () => ({}),
      addEventListener(type, fn) { (swListeners[type] ??= []).push(fn); }
    };
    sandbox.caches = { match: async () => (opts.offlineCached ? { ok: true } : null) };
  }
  const ctx = vm.createContext(sandbox);
  vm.runInContext(opts.page ? scriptOf(readFileSync(opts.page, "utf8")) : script, ctx);
  // The real exam draw is random and may hold ordering/rows questions, which need more than one pick to count as answered.
  // Tests that set one arbitrary pick per question would then depend on the draw, so the harness swaps those out
  // (same domain). The tests of the two formats put their questions into the queue themselves.
  vm.runInContext(`{
    const real = drawExam;
    globalThis.drawExamReal = real;   // the stratified draw, for the test that checks the format mix
    drawExam = function(){
      const queue = real(...arguments), used = new Set(queue.map(q => q.id));
      return queue.map(q => q.type === 'single' ? q
        : QUESTIONS.find(p => p.domain === q.domain && p.type === 'single' && !used.has(p.id) && used.add(p.id)));
    };
  }`, ctx);
  return {
    run: expr => vm.runInContext(expr, ctx),
    el: sel => document.querySelector(sel),
    // Values cross the vm boundary with foreign prototypes; JSON gives plain objects for deepEqual.
    json: expr => JSON.parse(vm.runInContext(`JSON.stringify(${expr})`, ctx)),
    store: data,
    html: () => document.querySelector("#app").innerHTML,
    // Fires the window listeners for an event type (storage events from another tab).
    winFire(type, e) { for (const fn of winListeners[type] ?? []) fn(e); },
    // Fires serviceWorker listeners; `swListeners.reloaded` records a location.reload().
    swFire(type, e) { for (const fn of swListeners[type] ?? []) fn(e); },
    swListeners,
    // A real keydown through the app's listeners; returns whether the default was prevented.
    key(key, target = null, mods = {}) {
      let prevented = false;
      const e = { key, target, ...mods, preventDefault() { prevented = true; } };
      for (const fn of docListeners.keydown ?? []) fn(e);
      return prevented;
    },
    // Fires the document's listeners for an event type, e.g. visibilitychange.
    fire(type) { for (const fn of docListeners[type] ?? []) fn({}); },
    // A real click through the #app listener, for an element with the given data attributes.
    async click(dataset) {
      const el = { dataset, disabled: false };
      for (const fn of document.querySelector("#app").listeners.click ?? []) {
        await fn({ target: { closest: () => el }, detail: 0, preventDefault() {} });
      }
    },
    // A real input event through the #app listener, for a field with the given id.
    async input(id, value, isComposing = false) {
      const el = { id, value, selectionStart: value.length };
      for (const fn of document.querySelector("#app").listeners.input ?? []) {
        await fn({ target: el, isComposing });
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
  assert.equal(sections.length, 12);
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
  assert.match(parseCards(allSections.replace("| front 1 | back |", "| front 1 | back | stray |"), naming).errors.join(), /3 cells, expected 2/);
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
  assert.match(app.run("storageBanner()"), /blocks local storage/);
  app.run("render()");
  assert.match(app.html(), /blocks local storage/);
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
  // The draw is random and digit keys only click single/multi options, so open on a single-choice question.
  app.run("{ const k = S.exam.queue.findIndex(q => q.type === 'single'); [S.exam.queue[0], S.exam.queue[k]] = [S.exam.queue[k], S.exam.queue[0]]; saveExam(); render(); }");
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
  assert.equal(e.total, 56, "51 bank questions plus the five-question case study");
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
  assert.match(html, /At\/above threshold/);
  assert.match(html, /Below threshold/);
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

test("the last bank question opens the case section, and the last case question leads to the grid", () => {
  const app = load();
  startExamWith(app);
  app.run("S.exam.idx = S.exam.caseStart - 1; S.exam.picks[S.exam.queue[S.exam.idx].id] = [0]");
  assert.match(app.run("examQuestion(S.exam)"), /Save & next/);
  app.run("advanceExam()");
  assert.equal(app.run("S.exam.idx"), app.run("S.exam.caseStart"), "the next question is the case study");
  assert.equal(app.run("S.exam.finished"), false);
  assert.equal(app.run("S.exam.recorded[S.exam.queue[S.exam.idx - 1].id]"), 1, "the last bank answer is recorded");
  assert.match(app.run("examQuestion(S.exam)"), /Case study/);
  assert.match(app.run("examQuestion(S.exam)"), /data-act="prev" disabled/);

  app.run("S.exam.idx = S.exam.queue.length - 1; S.exam.picks[S.exam.queue[S.exam.idx].id] = [0]");
  assert.match(app.run("examQuestion(S.exam)"), /Review and finish/);
  app.run("advanceExam()");
  assert.equal(app.run("S.exam.view"), "grid");
  assert.equal(app.run("S.exam.finished"), false);
  assert.equal(JSON.parse(app.store.get("ai103.exam.v1")).idx, 55);

  const grid = app.run("examGrid(S.exam)");
  assert.match(grid, /data-act="finish-exam"/);
  assert.match(grid, /54 unanswered · 0 flagged · unanswered questions count wrong/);
  assert.match(grid, /Case study:/);
  assert.doesNotMatch(grid, /id="clock"|id="clockPanel"/, "the sticky topbar clock owns the exam timer");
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
  assert.equal(app.run(key("Enter", button("pick"))), false, "a focused option activates itself instead of advancing");
  assert.equal(app.run("S.exam.idx"), 0);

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

test("a retired workflow item carries an exam-era note", () => {
  const app = load();
  const note = app.run("retiredNote(QUESTIONS.find(q => q.id === 'GEN-82'))");
  assert.match(note, /Exam-era feature/);
  assert.match(note, /Retired 1 December 2026/);
  assert.equal(app.run("retiredNote(QUESTIONS.find(q => q.id === 'GEN-79'))"), "");
});

test("the exam clock is the official 100 minutes, budgeted over 56 items", () => {
  const app = load();
  assert.equal(app.run("EXAM_MINUTES"), 100);
  assert.equal(app.run("EXAM_TOTAL"), 56);
  assert.equal(app.run("SECS_PER_QUESTION"), 107);
  const before = Date.now();
  app.run("startExam()");
  const left = app.run("S.exam.endsAt") - before;
  assert.ok(left >= 6000000 && left <= 6005000, "a 100-minute absolute deadline: " + left);
});

test("the paper ends with one five-question case study, recorded as reviewable items", () => {
  const app = load();
  app.run("startExam()");
  assert.equal(app.run("S.exam.caseStart"), 51);
  assert.equal(app.run("S.exam.queue.length"), 56);
  const caseIds = app.json("S.exam.queue.filter(q => q.caseId).map(q => q.id)");
  assert.equal(caseIds.length, 5);
  assert.equal(new Set(caseIds).size, 5, "no case question twice");
  assert.equal(app.run("new Set(S.exam.queue.filter(q => q.caseId).map(q => q.caseId)).size"), 1, "one case per paper");
  assert.equal(app.run("S.exam.queue.filter(q => q.caseId).every(q => !QUESTION_BY_ID.has(q.id))"), true);

  app.run("S.exam.idx = S.exam.caseStart; render()");
  const html = app.html();
  assert.match(html, /Case study:/);
  assert.match(html, /Requirements/);
  assert.match(html, /data-act="prev" disabled/);

  app.run("S.exam.queue.filter(q => q.caseId).forEach(q => { S.exam.picks[q.id] = q.answer.slice(); })");
  app.run("finishExam()");
  assert.equal(app.run("Object.keys(saved.questions).length"), 5, "each answered case item gets a review record");
  assert.equal(app.run("trackedCount()"), 0, "case items do not inflate the bank count");
  assert.ok(app.run(`saved.questions['${caseIds[0]}'].box`) >= 1, "a right case answer advances its box");
  const cid = app.run("S.exam.queue.find(q => q.caseId).caseId");
  assert.equal(app.run(`saved.cases['${cid}'].best`), 5);
  assert.equal(app.run("saved.exams[0].total"), 56);
  assert.equal(app.run("saved.exams[0].missed.length"), 51, "the case is tracked with the case studies, not missed");
});

test("a missed case item enters Drill and can be practised, without inflating bank counts", () => {
  const app = load();
  app.run("startExam()");
  const q = app.json("S.exam.queue.find(x => x.caseId)");
  app.run(`S.exam.queue.filter(x => x.caseId).forEach((x, i) => { S.exam.picks[x.id] = i ? x.answer.slice() : [(x.answer[0] + 1) % x.options.length]; })`);
  app.run("finishExam()");
  assert.ok(app.json("drillDue().map(x => x.id)").includes(q.id), "the missed case item is due today");
  assert.equal(app.run("trackedCount()"), 0, "bank counts stay bank-only");

  app.run(`practiseIds([${JSON.stringify(q.id)}])`);
  assert.equal(app.run("S.mode"), "practice");
  assert.deepEqual(app.json("S.practice.queue.map(x => x.id)"), [q.id]);
  assert.equal(app.json("S.practice.queue[0].caseId"), q.caseId);
});

test("a missed case item and its reason survive reload and merge, and stay in Drill and the forecast", () => {
  const app = load();
  app.run("startExam()");
  const q = app.json("S.exam.queue.find(x => x.caseId)");
  const id = JSON.stringify(q.id);
  app.run(`S.exam.queue.filter(x => x.caseId).forEach((x, i) => { S.exam.picks[x.id] = i ? x.answer.slice() : [(x.answer[0] + 1) % x.options.length]; })`);
  app.run(`finishExam(); setMissWhy(${id}, "misread")`);
  const before = app.json("saved.questions");

  const again = load({ "ai103.progress.v1": app.run("localStorage.getItem(KEY_PROGRESS)") });
  assert.deepEqual(again.json("saved.questions"), before, "all five case records load unchanged");
  assert.ok(again.json("drillDue().map(x => x.id)").includes(q.id), "the miss is still due");
  assert.match(again.run("missWhyPanel()"), new RegExp(`Misread the question[\\s\\S]*data-ids="${q.id}"`));
  assert.equal(again.run(`mergeProgress(saved, saved).questions[${id}].missWhy`), "misread");
  assert.equal(again.run("trackedCount()"), 0, "bank counts stay bank-only");
  const f = again.json("reviewForecast()");
  assert.equal(f.days[0].q, again.run("drillDue().length"), "the forecast agrees with Drill");
  assert.equal(f.tracked, 0);
  assert.equal(f.unseen, again.run("QUESTIONS.length"));

  assert.equal(again.run(`sanitizeProgress({ v: 1, questions: { "CS99-Q1": saved.questions[${id}] } }).questions["CS99-Q1"]`), undefined, "an unknown id is still dropped");
  assert.deepEqual(again.json(`sanitizeProgress({ v: 1, questions: { ${id}: { ...saved.questions[${id}], lastPicked: [0, 99] } } }).questions[${id}].lastPicked`), [0], "picks are checked against the case question");
});

test("a case-study result opens that case in the study view", async () => {
  const app = load();
  app.run("startExam(); const cs = S.exam.queue.find(q => q.caseId); S.exam.picks[cs.id] = cs.answer.slice(); finishExam()");
  const id = app.run("S.exam.queue.find(q => q.caseId).caseId");
  const qid = app.run("S.exam.queue.find(q => q.caseId).id");
  assert.match(app.html(), /Open this case study/);
  await app.click({ act: "open-case", id });
  assert.equal(app.run("S.mode"), "case");
  assert.equal(app.run("S.caseId"), id);
  assert.equal(app.run(`S.caseScored['${id}']`), true, "the exam answers are shown as feedback");
  assert.equal(app.run(`S.casePicks['${id}']['${qid}'].length`), 1, "the exam pick is copied into the case view");
  assert.match(app.html(), /Scenario and requirements/);
});

test("the case section is one-way: the map cannot jump into it or back out", async () => {
  const app = load();
  app.run("startExam()");
  assert.equal(app.run("examJumpAllowed(S.exam, 0)"), true);
  assert.equal(app.run("examJumpAllowed(S.exam, S.exam.caseStart)"), false, "locked before the last bank question");
  app.run("S.exam.idx = S.exam.caseStart");
  assert.equal(app.run("examJumpAllowed(S.exam, 0)"), false, "no return to the bank questions");
  assert.equal(app.run("examJumpAllowed(S.exam, S.exam.caseStart + 1)"), true);
  await app.click({ act: "prev" });
  assert.equal(app.run("S.exam.idx"), app.run("S.exam.caseStart"), "Previous is refused at the section boundary");
});

test("a snapshot resumes the case section and its answers", () => {
  const app = load();
  app.run("startExam()");
  app.run("S.exam.idx = S.exam.caseStart; S.exam.picks[S.exam.queue[S.exam.caseStart].id] = [0]; saveExam()");
  const snap = JSON.parse(app.store.get("ai103.exam.v1"));
  const again = load({ "ai103.exam.v1": JSON.stringify(snap) });
  assert.equal(again.run("S.exam.caseStart"), 51);
  assert.equal(again.run("S.exam.queue.filter(q => q.caseId).length"), 5);
  assert.equal(again.run("S.exam.idx"), 51);
  assert.equal(again.run("Object.keys(S.exam.picks).length"), 1);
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
  assert.equal(app.run("saved.exams[0].expiredAway"), true);
  assert.match(app.run("S.status"), /^time expired$/);

  const q = app.json("QUESTIONS.slice(0, 51).map(q => q.id)");
  const away = load({ "ai103.exam.v1": JSON.stringify({ v: 1, ids: q, picks: {}, flags: {}, idx: 0, recorded: {}, dwell: {}, endsAt: Date.now() - 1000 }) });
  assert.equal(away.run("S.exam.finished"), true);
  assert.equal(away.run("saved.exams[0].expiredAway"), true);
  assert.match(away.run("S.status"), /time expired while you were away/);
});

test("the real key handler routes exam, grid and practice keys", () => {
  const app = load();
  startExamWith(app);
  // Digit keys click an option; the order and rows formats do not take them, so start on a single-choice question.
  app.run("{ const k = S.exam.queue.findIndex(q => q.type === 'single'); [S.exam.queue[0], S.exam.queue[k]] = [S.exam.queue[k], S.exam.queue[0]]; render(); }");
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
  practice.run("S.practice.queue.sort((a, b) => (a.type === 'single' ? 0 : 1) - (b.type === 'single' ? 0 : 1)); render()");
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

/* ---------- confidence marking ---------- */

function seedQuestion(app, box) {
  app.run(`saved.questions[QUESTIONS[0].id] = { box: ${box}, due: 1, attempts: 3, wrongs: 0, lastPicked: [], lastAnswered: 1, lastCorrect: true, lastGuessed: false, note: '' }`);
}
const rec = app => app.json("saved.questions[QUESTIONS[0].id]");
const tomorrow = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); return d.getTime(); };

test("a correct guess leaves solid and returns tomorrow; other answers are unchanged", () => {
  for (const [from, to] of [[0, 0], [1, 1], [3, 1]]) {
    const app = load();
    seedQuestion(app, from);
    app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true, true)");
    assert.equal(rec(app).box, to);
    assert.equal(rec(app).due, tomorrow());
    assert.equal(rec(app).lastGuessed, true);
  }
  const app = load();
  seedQuestion(app, 3);
  assert.equal(app.run("solidCount()"), 1);
  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true, true)");
  assert.equal(app.run("solidCount()"), 0, "no longer solid");

  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true)"); // box 1 -> 2, unmarked
  assert.equal(rec(app).box, 2);
  assert.equal(rec(app).lastGuessed, false);
  assert.equal(app.run("solidCount()"), 1, "right unmarked brings it back");

  app.run("recordAnswer(QUESTIONS[0].id, [], false, true)"); // wrong guess
  assert.equal(rec(app).box, 0);
  assert.equal(rec(app).wrongs, 1);
  assert.equal(rec(app).lastGuessed, false);
  assert.equal(app.run("mistakeCount()"), 1);
});

test("lastGuessed survives sanitize, merge and reset, and old data loads as false", () => {
  const app = load();
  const id = app.json("QUESTIONS[0].id");
  const base = { box: 1, due: 5, attempts: 1, wrongs: 0, lastPicked: [], lastAnswered: 100, lastCorrect: true, note: "" };
  const clean = lastGuessed => app.json(`sanitizeProgress({ v: 1, questions: { ${JSON.stringify(id)}: ${JSON.stringify({ ...base, lastGuessed })} } }).questions[${JSON.stringify(id)}].lastGuessed`);
  assert.equal(clean(true), true);
  assert.equal(clean("yes"), false);
  assert.equal(clean(undefined), false);

  const merge = (a, b) => app.json(`mergeProgress(
    { v: 1, cases: {}, cards: {}, exams: [], questions: { ${JSON.stringify(id)}: ${JSON.stringify(a)} } },
    { v: 1, cases: {}, cards: {}, exams: [], questions: { ${JSON.stringify(id)}: ${JSON.stringify(b)} } }).questions[${JSON.stringify(id)}].lastGuessed`);
  assert.equal(merge({ ...base, lastGuessed: false }, { ...base, lastAnswered: 200, lastGuessed: true }), true);
  assert.equal(merge({ ...base, lastAnswered: 300, lastGuessed: false }, { ...base, lastAnswered: 200, lastGuessed: true }), false);

  seedQuestion(app, 2);
  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true, true); saved.questions[QUESTIONS[0].id].note = 'keep'; resetHistory(QUESTIONS[0].id)");
  assert.equal(rec(app).lastGuessed, false);
  assert.equal(rec(app).note, "keep");
});

/* ---------- sure & wrong ---------- */

const wrongPick = "[(QUESTIONS[0].answer[0] + 1) % QUESTIONS[0].options.length]";

test("lastSure records an unmarked Practice or Drill answer, never an exam one (R1, R2, R5)", () => {
  const app = load();
  practiceOn(app);
  app.run(`S.practice.picked = ${wrongPick}; submitAnswer()`);
  assert.equal(rec(app).lastSure, true, "unguessed Practice miss");
  assert.equal(app.run("sureCount()"), 1);

  const guessed = load();
  practiceOn(guessed);
  guessed.run(`S.practice.guessed = true; S.practice.picked = ${wrongPick}; submitAnswer()`);
  assert.equal(rec(guessed).lastSure, false, "guessed miss");
  assert.equal(rec(guessed).lastGuessed, false);
  assert.equal(guessed.run("sureCount()"), 0);
  assert.equal(guessed.run("mistakeCount()"), 1, "still a mistake");

  const drill = load();
  seedQuestion(drill, 0);
  drill.run("startDrill()");
  const q = drill.json("S.drill.queue[0].id");
  drill.run(`S.drill.picked = [(S.drill.queue[0].answer[0] + 1) % S.drill.queue[0].options.length]; submitAnswer()`);
  assert.equal(drill.json(`saved.questions[${JSON.stringify(q)}].lastSure`), true, "unguessed Drill miss");

  const omitted = load();
  omitted.run(`recordAnswer(QUESTIONS[0].id, ${wrongPick}, false)`);
  assert.equal(rec(omitted).lastSure, false, "no guess argument means not asked");
  omitted.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true)");
  assert.equal(rec(omitted).lastGuessed, false, "strict boolean, not null");
});

test("an exam miss never counts and clears an earlier sure miss; a right answer takes it off the list (R1, R2, R5)", () => {
  const app = load();
  startExamWith(app, { 0: "wrong" });
  app.run("S.exam.idx = 0; syncExamProgress()");
  const id = app.json("S.exam.queue[0].id");
  const r = () => app.json(`saved.questions[${JSON.stringify(id)}]`);
  assert.equal(r().lastCorrect, false);
  assert.equal(r().lastSure, false, "exam miss");
  assert.equal(app.run("sureCount()"), 0);

  app.run(`saved.questions[${JSON.stringify(id)}].lastSure = true`);
  app.run(`S.exam.picks[${JSON.stringify(id)}] = [(S.exam.queue[0].answer[0] + 2) % S.exam.queue[0].options.length]; syncExamProgress()`);
  assert.equal(r().lastSure, false, "an amended exam answer clears it");

  const later = load();
  practiceOn(later);
  later.run(`S.practice.picked = ${wrongPick}; submitAnswer()`);
  later.run(`recordAnswer(QUESTIONS[0].id, ${wrongPick}, false)`); // the exam path passes no guess argument
  assert.equal(later.run("sureCount()"), 0, "an exam miss after a sure miss clears it");

  const right = load();
  practiceOn(right);
  right.run(`S.practice.picked = ${wrongPick}; submitAnswer()`);
  right.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true, false)");
  assert.equal(rec(right).lastSure, true, "an unguessed right answer is sure");
  assert.equal(right.run("sureCount()"), 0, "but off the list through lastCorrect");
});

test("lastSure survives sanitize, merge and reset, and old data loads as false (R3, R4)", () => {
  const app = load();
  const id = app.json("QUESTIONS[0].id");
  const base = { box: 0, due: 5, attempts: 1, wrongs: 1, lastPicked: [], lastAnswered: 100, lastCorrect: false, lastGuessed: false, note: "" };
  const clean = lastSure => app.json(`sanitizeProgress({ v: 1, questions: { ${JSON.stringify(id)}: ${JSON.stringify({ ...base, lastSure })} } }).questions[${JSON.stringify(id)}].lastSure`);
  assert.equal(clean(true), true);
  assert.equal(clean("yes"), false);
  assert.equal(clean(undefined), false, "a record saved before this change never counts");

  const merge = (a, b) => app.json(`mergeProgress(
    { v: 1, cases: {}, cards: {}, exams: [], questions: { ${JSON.stringify(id)}: ${JSON.stringify(a)} } },
    { v: 1, cases: {}, cards: {}, exams: [], questions: { ${JSON.stringify(id)}: ${JSON.stringify(b)} } }).questions[${JSON.stringify(id)}].lastSure`);
  assert.equal(merge({ ...base, lastSure: false }, { ...base, lastAnswered: 200, lastSure: true }), true);
  assert.equal(merge({ ...base, lastAnswered: 300, lastSure: false }, { ...base, lastAnswered: 200, lastSure: true }), false);

  app.run(`recordAnswer(QUESTIONS[0].id, ${wrongPick}, false, false)`);
  assert.equal(rec(app).lastSure, true);
  app.run("saved.questions[QUESTIONS[0].id].note = 'keep'; resetHistory(QUESTIONS[0].id)");
  assert.equal(rec(app).lastSure, false);

  const fresh = load();
  fresh.run(`recordAnswer(QUESTIONS[1].id, QUESTIONS[1].answer, true)`);
  assert.equal(fresh.json("saved.questions[QUESTIONS[1].id].lastSure"), false, "new record default");
  fresh.run("saveNote(QUESTIONS[2].id, 'n')");
  assert.equal(fresh.json("saved.questions[QUESTIONS[2].id].lastSure"), false, "note-only record default");
});

test("the Sure & wrong chip counts, filters, summarises and clears through real clicks (R6, R7, R8)", async () => {
  const app = load();
  app.run("S.mode = 'practice'; ensurePractice()");
  assert.match(app.run("practiceView()"), /data-act="sure"\s+aria-pressed="false" disabled>Sure &amp; wrong \(0\)<\/button>/);
  assert.match(app.run("practiceView()"), /My mistakes \(\d+\)<\/button>\s*<button class="chip " type="button" data-act="sure"/, "directly after My mistakes");

  app.run(`recordAnswer(QUESTIONS[0].id, ${wrongPick}, false, false); recordAnswer(QUESTIONS[1].id, [(QUESTIONS[1].answer[0] + 1) % QUESTIONS[1].options.length], false, true); render()`);
  assert.match(app.run("practiceView()"), /aria-pressed="false">Sure &amp; wrong \(1\)<\/button>/);
  await app.click({ act: "sure" });
  assert.equal(app.run("S.filters.sure"), true);
  assert.deepEqual(app.json("filteredPool().map(q => q.id)"), [app.json("QUESTIONS[0].id")]);
  assert.equal(app.run("S.practice.queue.length"), 1);
  const html = app.run("practiceView()");
  assert.match(html, /aria-pressed="true">Sure &amp; wrong \(1\)/);
  assert.match(html, /<span class="fcount">1<\/span>/);
  app.run("S.filters.mistakes = true");
  assert.match(app.run("practiceView()"), /my mistakes · sure &amp; wrong/);

  await app.click({ act: "clear-filters" });
  assert.equal(app.run("S.filters.sure"), false);
  app.run("S.filters.sure = true; startSkill(QUESTIONS[0].domain, QUESTIONS[0].skill)");
  assert.equal(app.run("S.filters.sure"), false, "startSkill clears it");
  app.run("S.filters.sure = true; practiseIds([QUESTIONS[0].id])");
  assert.equal(app.run("S.filters.sure"), false, "practiseIds clears it");
  const init = load();
  assert.equal(init.run("S.filters.sure"), false, "initial state");
});

function practiceOn(app, list = "[QUESTIONS[0], QUESTIONS[1]]") {
  app.run(`S.mode = 'practice'; S.practice = { queue: ${list}, idx: 0, picked: [], guessed: false, submitted: false, answers: {}, finished: false }`);
}

test("the toggle marks one question only, and the feedback says so", () => {
  const app = load();
  practiceOn(app);
  assert.match(app.run("practiceView()"), /data-act="guess" aria-pressed="false">I'm guessing/);
  assert.match(app.run("practiceView()"), /G to mark a guess/);

  app.key("g");
  assert.equal(app.run("S.practice.guessed"), true);
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "Marked as a guess.");
  assert.match(app.run("practiceView()"), /class="chip active" type="button" data-act="guess" aria-pressed="true"/);
  app.key("g", null, { ctrlKey: true });
  assert.equal(app.run("S.practice.guessed"), true, "Ctrl+G is left to the browser");

  app.run("S.practice.picked = QUESTIONS[0].answer.slice(); submitAnswer()");
  const html = app.run("practiceView()");
  assert.match(html, /✓ Correct · guess/);
  assert.match(html, /badge warn/);
  assert.match(html, /comes back tomorrow and does not count as solid/);
  assert.doesNotMatch(html, /data-act="guess"/, "hidden after submitting");
  assert.doesNotMatch(html, /Copy re-learn prompt/);
  assert.match(app.run("document.querySelector('#srStatus').textContent"), /^Correct, marked as a guess\. Correct answer /);

  app.run("resetHistory(QUESTIONS[0].id)");
  assert.doesNotMatch(app.run("practiceView()"), /comes back tomorrow/, "the sentence follows the record");

  app.run("advance()");
  assert.equal(app.run("S.practice.guessed"), false, "off for the next question");
  app.run("S.practice.guessed = false; S.practice.picked = [(QUESTIONS[1].answer[0] + 1) % QUESTIONS[1].options.length]; toggleGuess(); submitAnswer()");
  assert.equal(app.json("S.practice.answers[QUESTIONS[1].id].guessed"), false, "a wrong guess is just wrong");
  assert.match(app.run("practiceView()"), /Copy re-learn prompt/);
});

test("Enter on the toggle toggles it, and Enter elsewhere still submits", () => {
  const app = load();
  practiceOn(app);
  app.key("1");
  const toggle = { tagName: "BUTTON", dataset: { act: "guess" } };
  app.key("Enter", toggle);
  assert.equal(app.run("S.practice.submitted"), false, "the toggle owns its Enter");
  app.key("Enter");
  assert.equal(app.run("S.practice.submitted"), true);
});

test("G does nothing on Drill home, a summary, or in Exam", () => {
  const app = load();
  seedQuestion(app, 0);
  app.run("startDrill(); S.drillAtHome = true");
  app.key("g");
  assert.equal(app.run("S.drill.guessed"), false, "Drill home has no visible question");

  const done = load();
  practiceOn(done);
  done.run("S.practice.finished = true");
  done.key("g");
  assert.equal(done.run("S.practice.guessed"), false);

  const exam = load();
  exam.run("startExam()");
  exam.key("g");
  assert.equal(exam.run("S.exam.guessed"), undefined);
  assert.doesNotMatch(exam.run("examQuestion(S.exam)"), /I'm guessing/);
});

test("summaries count guesses: every correct guess in Practice, first tries only in Drill", () => {
  const app = load();
  practiceOn(app);
  app.run("S.practice.guessed = true; S.practice.picked = QUESTIONS[0].answer.slice(); submitAnswer(); advance()");
  app.run("S.practice.picked = QUESTIONS[1].answer.slice(); submitAnswer(); advance()");
  assert.match(app.run("practiceSummary(S.practice)"), /100%[\s\S]*1 correct answer\(s\) were guesses/);

  const none = load();
  practiceOn(none, "[QUESTIONS[0]]");
  none.run("S.practice.picked = QUESTIONS[0].answer.slice(); submitAnswer(); advance()");
  assert.doesNotMatch(none.run("practiceSummary(S.practice)"), /guesses/);

  const drill = load();
  drill.run("for (const q of QUESTIONS.slice(0, 2)) recordAnswer(q.id, [], false)");
  drill.run("startDrill()");
  const [a, b] = drill.json("S.drill.queue.map(q => q.id)");
  const answer = (id, right, guess) => drill.run(`(() => {
    const q = QUESTION_BY_ID.get(${JSON.stringify(id)});
    S.drill.guessed = ${guess};
    S.drill.picked = ${right} ? q.answer.slice() : [(q.answer[0] + 1) % q.options.length];
    submitAnswer(); advance();
  })()`);
  answer(a, false, false); // missed, so it requeues
  answer(b, true, true);   // a first-try correct guess: counted, and not requeued
  assert.equal(drill.run("S.drill.queue.length"), 3);
  answer(a, true, true);   // a correct guess on the retry: not a first-try guess
  assert.equal(drill.run("S.drill.finished"), true);
  assert.match(drill.run("drillSummary()"), /1 of 2 right on the first try/);
  assert.match(drill.run("drillSummary()"), /1 first-try answer\(s\) were guesses/);
});

test("My guesses filters, combines, and clears", () => {
  const app = load();
  assert.match(app.run("(S.mode = 'practice', practiceView())"), /aria-pressed="false" disabled>My guesses \(0\)/);
  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true, true)");
  const domain = app.json("QUESTIONS[0].domain");
  const other = app.json("DOMAINS.map(d => d.id)").find(d => d !== domain);
  assert.equal(app.run("guessCount()"), 1);
  app.run("S.filters.guesses = true");
  assert.deepEqual(app.json("filteredPool().map(q => q.id)"), [app.json("QUESTIONS[0].id")]);
  app.run(`S.filters.domain = ${JSON.stringify(other)}`);
  assert.equal(app.run("filteredPool().length"), 0);
  app.run("S.filters.domain = 'all'; S.filters.mistakes = true");
  assert.equal(app.run("filteredPool().length"), 0, "both chips must match");
  app.run("buildPracticeSet()");
  const empty = app.run("practiceView()");
  assert.match(empty, /mistake, guess, code, and search combination/);
  assert.match(empty, /my mistakes · my guesses/);
  assert.match(empty, /aria-pressed="true">My guesses \(1\)/);
  app.run("practiseIds([QUESTIONS[1].id])");
  assert.equal(app.run("S.filters.guesses"), false, "practiseIds clears it");
});

test("Home labels bank mastery and shows the latest closed-book mock", () => {
  const app = load();
  assert.match(app.html(), /Bank mastery/);
  assert.match(app.html(), /Latest closed-book mock/);
  assert.match(app.html(), /Latest closed-book mock: none yet/);

  app.run("saved.exams = ["
    + "{ at: 1, correct: 40, total: 56, answered: 56, domains: {}, missed: [], expiredAway: false },"
    + "{ at: 2, correct: 10, total: 56, answered: 56, domains: {}, missed: [], expiredAway: false, openBook: true },"
    + "{ at: 3, correct: 50, total: 56, answered: 56, domains: {}, missed: [], expiredAway: false, focus: true }"
    + "]; render()");
  assert.match(app.html(), /Latest closed-book mock: 71%/);
});

test("the note explains guesses, and guesses are not mistakes", () => {
  const app = load();
  assert.match(app.run("progressView()"), /takes the question out of solid until you get it right unmarked\. Bank mastery is a study indicator/);
  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true, true)");
  assert.equal(app.run("mistakeCount()"), 0);
  assert.match(app.run("drillHome()"), /A correct answer marked as a guess comes back the next day/);
});

test("score ring and bar tone helpers clamp percentages and follow the study threshold", () => {
  const app = load();
  assert.equal(app.run("pctClamp(-20)"), 0);
  assert.equal(app.run("pctClamp(140)"), 100);
  assert.equal(app.run("pctClamp('x')"), 0);
  assert.equal(app.run("pctClamp(33.6)"), 34);
  assert.equal(app.run("barClass(0)"), "bar");
  assert.equal(app.run("barClass(1)"), "bar warn");
  assert.equal(app.run(`barClass(${app.run("PASS_MARK") - 1})`), "bar warn");
  assert.equal(app.run(`barClass(${app.run("PASS_MARK")})`), "bar good");
  const ring = app.run("scoreRing(140, { tone: 'good', size: 'lg', label: 'Bank readiness', caption: 'readiness' })");
  assert.match(ring, /role="img" aria-label="Bank readiness: 100%"/);
  assert.match(ring, /stroke-dasharray="100 0"/);
  assert.match(ring, /class="score-ring lg good"/);
  const low = app.run("scoreRing(-5)");
  assert.match(low, /aria-label="Score: 0%"/);
  assert.match(low, /stroke-dasharray="0 100"/);
  const pending = app.run("scoreRing(0, { tone: 'warn', size: 'lg', pending: true, caption: 'not yet solid' })");
  assert.match(pending, /class="score-ring lg warn zero pending"/);
});

/* ---------- keyboard: the focused control owns Enter ---------- */

test("Enter on other controls never records an answer in Practice or Drill", () => {
  const app = load();
  practiceOn(app);
  app.key("1");
  const chip = { tagName: "BUTTON", dataset: { act: "guesses" } };
  assert.equal(app.key("Enter", chip), false);
  assert.equal(app.run("S.practice.submitted"), false, "a filter chip does not submit");
  assert.equal(app.key("Enter", { tagName: "A", dataset: {} }), false);
  assert.equal(app.run("S.practice.submitted"), false, "a link does not submit");

  const option = { tagName: "BUTTON", dataset: { act: "pick" } };
  assert.equal(app.key("Enter", option), true);
  assert.equal(app.run("S.practice.submitted"), true, "a focused option still submits");
  assert.equal(app.key("Enter", { tagName: "A", dataset: {} }), false);
  assert.equal(app.run("S.practice.idx"), 0, "the source link does not advance");
  assert.equal(app.key("Enter"), true);
  assert.equal(app.run("S.practice.idx"), 1);
});

test("keys do nothing to a hidden drill question or a finished set", () => {
  const app = load();
  seedQuestion(app, 0);
  app.run("startDrill(); S.drillAtHome = true");
  app.key("1");
  assert.equal(app.run("S.drill.picked.length"), 0, "digits on Drill home");
  app.run("S.drill.picked = [0]");
  app.key("Enter");
  assert.equal(app.run("S.drill.submitted"), false, "Enter on Drill home");

  const done = load();
  practiceOn(done, "[QUESTIONS[0]]");
  done.run("S.practice.picked = QUESTIONS[0].answer.slice(); submitAnswer(); advance()");
  assert.equal(done.run("S.practice.finished"), true);
  done.key("1");
  assert.equal(done.run("S.practice.picked.length"), done.run("QUESTIONS[0].answer.length"), "digits on a summary");
});

test("browser shortcuts and held keys are ignored", () => {
  const app = load();
  practiceOn(app);
  app.key("1", null, { ctrlKey: true });
  app.key("1", null, { metaKey: true });
  app.key("1", null, { altKey: true });
  assert.equal(app.run("S.practice.picked.length"), 0);
  app.key("g", null, { repeat: true });
  assert.equal(app.run("S.practice.guessed"), false);

  const exam = load();
  exam.run("startExam()");
  exam.key("f", null, { ctrlKey: true });
  assert.equal(exam.run("Object.keys(S.exam.flags).length"), 0, "Ctrl+F does not flag");

  const recall = load();
  recall.run("startRecall('all')");
  recall.key("Enter", null, { repeat: true });
  assert.equal(recall.run("S.recall.revealed"), false, "a held Enter does not reveal the next card");
});

test("dwell only runs on the question view", () => {
  const app = load();
  app.run("startExam(); pauseDwell(); S.exam.view = 'grid'; beginDwell()");
  assert.equal(app.run("S.exam.enteredAt"), 0);
  app.run("S.exam.view = 'question'; beginDwell()");
  assert.ok(app.run("S.exam.enteredAt") > 0);
});

test("import reports cards and attempts as well as questions", async () => {
  const app = load();
  const id = app.json("CARDS[0].id");
  const file = JSON.stringify({ v: 1, questions: {}, cases: {}, exams: [{ at: 5, total: 51, correct: 40 }],
    cards: { [id]: { box: 1, due: 5, attempts: 1, wrongs: 0, lastAnswered: 3 } } });
  app.run(`var importFile = { text: async () => ${JSON.stringify(file)} }`);
  app.run("importProgress(importFile, 'replace')");
  await new Promise(resolve => setImmediate(resolve));
  assert.match(app.run("S.status"), /0 tracked question\(s\), 1 recall card\(s\), 1 exam attempt\(s\), and 0 lab\(s\) done/);
});

test("the guess and mistake chips, Drill's toggle, and clearing work through real clicks", async () => {
  const app = load();
  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true, true); S.mode = 'practice'; ensurePractice()");
  await app.click({ act: "guesses" });
  assert.equal(app.run("S.filters.guesses"), true);
  assert.equal(app.run("S.practice.queue.length"), 1);
  await app.click({ act: "clear-filters" });
  assert.equal(app.run("S.filters.guesses"), false);
  app.run("S.filters.guesses = true; startSkill(QUESTIONS[0].domain, QUESTIONS[0].skill)");
  assert.equal(app.run("S.filters.guesses"), false, "startSkill clears it");

  const drill = load();
  seedQuestion(drill, 0);
  drill.run("startDrill()");
  const html = drill.run("drillQuestion()");
  assert.match(html, /data-act="guess"/);
  assert.match(html, /G to mark a guess/);

  const over = load();
  practiceOn(over);
  over.run("S.practice.guessed = true; ask = async () => true");
  await over.click({ act: "start-over" });
  assert.equal(over.run("S.practice.guessed"), false, "start over clears it");
});

/* ---------- code-reading questions ---------- */

test("validateCode accepts good shapes and rejects bad ones", () => {
  assert.deepEqual(validateCode({ id: "A" }), []);
  assert.deepEqual(validateCode({ id: "A", code: "x = 1", lang: "python" }), []);
  assert.match(validateCode({ id: "A", code: "  ", lang: "python" }).join(), /non-empty/);
  assert.match(validateCode({ id: "A", code: 5, lang: "python" }).join(), /non-empty/);
  assert.match(validateCode({ id: "A", code: "x" }).join(), /lang must be/);
  assert.match(validateCode({ id: "A", code: "x", lang: "ruby" }).join(), /lang must be/);
  assert.match(validateCode({ id: "A", lang: "json" }).join(), /lang without code/);
  assert.deepEqual(validateCode({ id: "A", code: "x = 1", lang: "python", fix: true }), []);
  assert.match(validateCode({ id: "A", fix: true }).join(), /fix must be true/);
  assert.match(validateCode({ id: "A", code: "x = 1", lang: "python", fix: "yes" }).join(), /fix must be true/);
  assert.match(validateCode({ id: "C", code: "x", lang: "json" }, { caseStudy: true }).join(), /case-study/);
  assert.deepEqual(validateCode({ id: "C" }, { caseStudy: true }), []);
});

test("the bank has code questions with the expected shape, and existing options did not move", () => {
  const app = load();
  const code = app.json("QUESTIONS.filter(q => q.code)");
  const ids = code.map(q => q.id).sort();
  assert.equal(new Set(ids).size, ids.length, "code ids are unique");
  assert.ok(ids.length >= 14, "the bank keeps a code-reading set");
  assert.ok(ids.every(id => /^CODE-\d{2}$/.test(id)), ids.join());
  for (const q of code) {
    assert.equal(q.type, "single", q.id);
    assert.equal(q.options.length, 4, q.id);
    assert.ok(q.code.trim().length > 20, q.id);
    assert.ok(["python", "json", "xml", "yaml"].includes(q.lang), q.id);
  }
  assert.equal(app.run("QUESTIONS.length"), BANK);
  assert.deepEqual(app.json("QUESTION_BY_ID.get('PLAN-01').options"), ["Global Standard deployment", "Data Zone Standard", "Standard deployment", "Global Batch"]);   // wording was evened out for length; the positions are what saved answers depend on
  assert.deepEqual(app.json("QUESTION_BY_ID.get('PLAN-01').answer"), [1]);
});

test("code renders escaped in every view that shows a question", () => {
  const app = load();
  const block = app.run("codeBlock(QUESTION_BY_ID.get('CODE-15'))");
  assert.match(block, /^<pre class="code" tabindex="0" role="region" aria-label="Code \(xml\)"><code>&lt;speak/);
  assert.equal(app.run("codeBlock(QUESTION_BY_ID.get('PLAN-01'))"), "");

  const q = "QUESTION_BY_ID.get('CODE-02')";
  app.run(`S.mode = 'practice'; S.practice = { queue: [${q}], idx: 0, picked: [], guessed: false, submitted: false, answers: {}, finished: false }`);
  assert.match(app.run("practiceView()"), /<\/h2>\s*<pre class="code"/);
  app.run(`startExam(); S.exam.queue[0] = ${q}`);
  assert.match(app.run("examQuestion(S.exam)"), /<\/h2>\s*<pre class="code"/);
  app.run(`S.drill = { queue: [${q}], idx: 0, picked: [], guessed: false, submitted: false, answers: {}, requeued: {}, firstTry: {}, firstPick: {}, firstGuessed: {}, finished: false }`);
  assert.match(app.run("drillQuestion()"), /class="code"/);
  assert.match(app.run(`reviewDetails([{ q: ${q}, picked: [] }])`), /class="code"/);
});

test("code reaches the re-learn prompt, the bank markdown, and search", () => {
  const app = load();
  const prompt = app.run("buildLearnPrompt(QUESTION_BY_ID.get('CODE-07'), [1])");
  assert.ok(prompt.indexOf("CODE (json)") > 0 && prompt.indexOf("CODE (json)") < prompt.indexOf("OPTIONS"));
  assert.match(prompt, /"search": "\*"/);
  const md = readFileSync(path.join(gen, "question-bank.md"), "utf8");
  assert.match(md, /### CODE-07[^\n]*\r?\n\r?\n[^\n]+\r?\n\r?\n```json\r?\n\{/);
  app.run("S.filters.search = 'recognize_once'");
  assert.deepEqual(app.json("filteredPool().map(q => q.id)"), ["CODE-14", "CODE-51"]);
});

test("the Code reading chip filters, combines and clears", async () => {
  const app = load();
  const codeCount = app.run("QUESTIONS.filter(q => q.code).length");
  app.run("S.mode = 'practice'; ensurePractice()");
  assert.match(app.run("practiceView()"), new RegExp(`data-act="code"\\s+aria-pressed="false">Code reading \\(${codeCount}\\)`));
  await app.click({ act: "code" });
  assert.equal(app.run("S.practice.queue.length"), Math.min(20, codeCount));   // the default set size
  assert.ok(app.run("S.practice.queue.every(q => q.code)"));
  app.run("S.filters.domain = 'vision'");
  assert.equal(app.run("filteredPool().length"), app.run("QUESTIONS.filter(q => q.code && q.domain === 'vision').length"));
  app.run("S.filters.mistakes = true; buildPracticeSet()");
  assert.match(app.run("practiceView()"), /code reading/);
  assert.match(app.run("practiceView()"), /mistake, guess, code, and search combination/);
  await app.click({ act: "clear-filters" });
  assert.equal(app.run("S.filters.code"), false);
});

test("the exam draw keeps the real domain weights", () => {
  const app = load();
  for (let i = 0; i < 20; i++) {
    const counts = app.json("drawExam().filter(q => !q.caseId).reduce((m, q) => (m[q.domain] = (m[q.domain] || 0) + 1, m), {})");
    assert.deepEqual(counts, { plan: 14, genai: 17, vision: 7, text: 7, info: 6 });
  }
});

test("every exam paper carries the minimum mix of non-single formats", () => {
  const app = load();
  for (const focus of [false, true]) for (let i = 0; i < 40; i++) {
    const paper = app.json(`drawExamReal(${focus}).map(q => ({ id: q.id, domain: q.domain, f: formatOf(q) }))`);
    const n = f => paper.filter(q => q.f === f).length;
    assert.equal(paper.length, 56, "51 bank questions plus the five-question case study");
    assert.equal(new Set(paper.map(q => q.id)).size, 56, "no question twice");
    assert.ok(n('multi') >= 2 && n('yn') >= 1 && n('rows') >= 1 && n('order') >= 1, JSON.stringify(paper.map(q => q.f)));
    assert.deepEqual(app.json(`drawExamReal(${focus}).filter(q => !q.caseId).reduce((m, q) => (m[q.domain] = (m[q.domain] || 0) + 1, m), {})`), { plan: 14, genai: 17, vision: 7, text: 7, info: 6 });
  }
});

test("code questions have their own balanced answer spread", () => {
  const app = load();
  const letters = app.json("QUESTIONS.filter(q => q.code).sort((a, b) => a.id.localeCompare(b.id)).map(q => q.answer[0])");
  const full = letters.length - letters.length % 4;
  for (let i = 0; i < full; i += 4) {
    assert.deepEqual(letters.slice(i, i + 4).sort(), [0, 1, 2, 3], "each full block of four uses every letter once");
  }
  const tail = letters.slice(full);
  assert.equal(new Set(tail).size, tail.length, "the final partial block uses distinct letters");
  assert.ok(tail.every(l => l >= 0 && l <= 3), tail.join());
});

test("a code fence inside code is rejected, and mistakes export includes the code", () => {
  assert.match(validateCode({ id: "A", code: "x\n```\ny", lang: "python" }).join(), /fence/);
  const app = load();
  let text = "";
  app.run("download = (name, body) => { globalThis.__out = body; }");
  app.run("recordAnswer('CODE-07', [9], false); exportMistakes()");
  text = app.run("globalThis.__out");
  assert.match(text, /### CODE-07[^\n]*\n\n[^\n]+\n\n```json\n\{/);
});

test("starred export: nothing starred says so, starred questions export even without answer history", async () => {
  const app = load();
  app.run("download = (name, body) => { globalThis.__out = body; globalThis.__name = name; }");
  await app.click({ act: "export-starred" });
  assert.equal(app.run("globalThis.__out"), undefined, "nothing downloaded");
  assert.match(app.run("S.status"), /No starred questions/);
  app.run("saved.stars['CODE-07'] = true");
  await app.click({ act: "export-starred" });
  const text = app.run("globalThis.__out");
  assert.match(text, /^# AI-103 — starred questions/);
  assert.match(text, /1 question\(s\) starred for later/);
  assert.match(text, /### CODE-07/);
  assert.match(text, /\*\*You picked:\*\* —/);
  assert.match(app.run("globalThis.__name"), /^ai103-starred-\d{4}-\d{2}-\d{2}\.md$/);
  assert.match(app.run("S.status"), /Starred questions exported/);
});

/* ---------- exam date and today's plan ---------- */

const dayKey = (offset, base = new Date()) => {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
  return d.toLocaleDateString("en-CA");
};
async function saveDate(app, value) {
  app.run(`document.querySelector('#planDate').value = ${JSON.stringify(value)}`);
  await app.click({ act: "plan-save" });
}

test("final week rows come from 12-exam-day.md, and a missing day fails", () => {
  const app = load();
  const rows = app.json("DATA.finalWeek");
  assert.deepEqual(rows.map(r => r.day), [-7, -6, -5, -4, -3, -2, -1, 0]);
  assert.match(rows[6].text, /No new material/);
  const md = readFileSync(path.join(exam, "12-exam-day.md"), "utf8");
  assert.deepEqual(parseFinalWeek(md).errors, []);
  assert.match(parseFinalWeek(md.replace(/\| −3 \|[^\n]*\n/, "")).errors.join(), /expected days/);
  assert.match(parseFinalWeek("# nothing").errors.join(), /not found/);
});

test("days left counts local calendar days, across a daylight-saving change", () => {
  const app = load();
  const now = "new Date(2026, 2, 7, 23, 30)";
  assert.equal(app.run(`daysLeft('2026-03-07', ${now})`), 0);
  assert.equal(app.run(`daysLeft('2026-03-08', ${now})`), 1);
  assert.equal(app.run(`daysLeft('2026-03-10', ${now})`), 3);
  assert.equal(app.run(`daysLeft('2026-11-02', new Date(2026, 9, 31, 1))`), 2);
  assert.equal(app.run(`daysLeft('2026-03-06', ${now})`), -1);
});

test("saving, rejecting and clearing the exam date", async () => {
  const app = load();
  app.run("S.mode = 'progress'");
  assert.match(app.run("planPanel()"), /Set your exam date to get a daily plan\./);
  assert.doesNotMatch(app.run("planPanel()"), /Clear date/);

  await saveDate(app, dayKey(-1));
  assert.deepEqual(app.json("saved.plan"), {});
  assert.equal(app.run("S.planError"), "Choose today or a later date.");
  await saveDate(app, "");
  assert.deepEqual(app.json("saved.plan"), {});

  await saveDate(app, dayKey(20));
  assert.equal(app.run("saved.plan.examDate"), dayKey(20));
  assert.equal(app.run("saved.plan.day"), dayKey(0), "saving takes today's snapshot");
  assert.equal(app.run("saved.plan.unseenAtStart"), BANK);
  assert.equal(JSON.parse(app.store.get("ai103.progress.v1")).plan.examDate, dayKey(20));
  assert.match(app.run("planPanel()"), /Clear date/);

  await app.click({ act: "plan-clear" });
  assert.deepEqual(app.json("saved.plan"), {});
});

test("sanitize keeps a valid plan, drops bad fields, and keeps the snapshot whole", () => {
  const app = load();
  const clean = plan => app.json(`sanitizeProgress({ v: 1, questions: {}, plan: ${JSON.stringify(plan)} }).plan`);
  assert.deepEqual(clean({ examDate: "2026-12-01", day: "2026-11-04", unseenAtStart: 10, freshCardsAtStart: 3 }),
    { examDate: "2026-12-01", day: "2026-11-04", unseenAtStart: 10, freshCardsAtStart: 3 });
  assert.deepEqual(clean({ examDate: "2026-02-30" }), {}, "not a real date");
  assert.deepEqual(clean({ examDate: "12/01/2026" }), {});
  assert.deepEqual(clean({ examDate: "2026-12-01", day: "2026-11-04", unseenAtStart: 10 }), { examDate: "2026-12-01" }, "partial snapshot dropped");
  assert.deepEqual(clean({ examDate: "2026-12-01", day: "2026-11-04", unseenAtStart: -1, freshCardsAtStart: 3 }), { examDate: "2026-12-01" });
  assert.deepEqual(clean("nope"), {});
  assert.deepEqual(app.json("sanitizeProgress({ v: 1, questions: {} }).plan"), {});

  const merged = (a, b) => app.json(`mergeProgress(
    { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: ${JSON.stringify(a)} },
    { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: ${JSON.stringify(b)} }).plan`);
  const snap = { day: "2026-11-04", unseenAtStart: 1, freshCardsAtStart: 1 };
  assert.deepEqual(merged({ examDate: "2026-12-01", ...snap }, { examDate: "2026-12-09", ...snap }), { examDate: "2026-12-09" });
  assert.deepEqual(merged({ examDate: "2026-12-01", ...snap }, {}), { examDate: "2026-12-01" });

  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(9))} }; resetAllProgress()`);
  assert.deepEqual(app.json("saved.plan"), {});
});

test("the daily target is fixed for the day, and done rises as you work", async () => {
  const app = load();
  await saveDate(app, dayKey(17));             // 10 days until day −7
  let st = app.json("planState()");
  assert.equal(st.mode, "plan");
  assert.equal(st.days, 17);
  assert.deepEqual([st.q.done, st.q.target], [0, TARGET]);
  const cardTarget = Math.ceil(app.run("CARDS.length") / 10);
  assert.deepEqual([st.c.done, st.c.target], [0, cardTarget]);
  const html = app.run("planPanel()");
  assert.match(html, /17 days to your exam \(/);
  assert.match(html, new RegExp("New questions</span><b>0 of " + TARGET + "<"));
  assert.match(html, new RegExp("New recall cards</span><b>0 of " + cardTarget + "<"));
  assert.match(html, /Due reviews<\/span><b>0</);

  app.run("for (const q of QUESTIONS.slice(0, 5)) recordAnswer(q.id, q.answer, true)");
  st = app.json("planState()");
  assert.deepEqual([st.q.done, st.q.target], [5, TARGET], "the target stays");
  app.run("takeDaySnapshot()");
  assert.equal(app.run("saved.plan.unseenAtStart"), BANK, "the snapshot is not retaken the same day");

  await app.click({ act: "plan-new" });
  assert.equal(app.run("S.mode"), "practice");
  assert.equal(app.run("S.practice.queue.length"), TARGET - 5);
  assert.ok(app.run("S.practice.queue.every(q => !hasHistory(saved.questions[q.id]))"), "only unseen questions");

  app.run("for (const q of QUESTIONS.slice(0, 5)) resetHistory(q.id)");
  app.run("for (const q of QUESTIONS.slice(5, 10)) resetHistory(q.id)");
  st = app.json("planState()");
  assert.equal(st.q.done, 0, "never negative");

  app.run("for (const q of QUESTIONS) recordAnswer(q.id, q.answer, true)");
  const done = app.run("planPanel()");
  assert.match(done, /Every question seen\. Keep Drill due-free\./);
  assert.doesNotMatch(done, /Practise new questions/);
  assert.match(done, /New questions|Every question seen/);
});

test("a new day takes a new snapshot", () => {
  const app = load();
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(30))}, day: ${JSON.stringify(dayKey(-1))}, unseenAtStart: 999, freshCardsAtStart: 999 }`);
  app.run("progressView()");
  assert.equal(app.run("saved.plan.day"), dayKey(0));
  assert.equal(app.run("saved.plan.unseenAtStart"), BANK);
});

test("the final week, exam day, a passed date, and singular days", () => {
  const app = load();
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(3))} }`);
  let html = app.run("planPanel()");
  assert.match(html, /3 days to your exam/);
  assert.match(html, /Day −3/);
  assert.match(html, /Quiz again, exam mode/);
  assert.match(html.replace(/<[^>]+>/g, ""), /From the final week plan in 12-exam-day\.md\./);
  assert.match(html, new RegExp(BANK + " questions not seen yet"));
  assert.doesNotMatch(html, /New questions:/);

  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(1))} }`);
  assert.match(app.run("planPanel()"), /1 day to your exam/);

  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(0))} }`);
  html = app.run("planPanel()");
  assert.match(html, /Your exam is today\./);
  assert.match(html, /Day 0/);

  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(-2))} }`);
  html = app.run("planPanel()");
  assert.match(html, /Your exam date has passed\./);
  assert.match(html, /Clear date/);
});

test("the plan changes nothing else", () => {
  const app = load();
  const before = app.json("[weightedReadiness(), nextAction(), drillDue().length]");
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(20))} }; takeDaySnapshot()`);
  assert.deepEqual(app.json("[weightedReadiness(), nextAction(), drillDue().length]"), before);
  assert.doesNotMatch(app.run("planPanel()"), /predict|likely to pass/i);
});

test('one unseen question is singular in the final week', () => {
  const app = load();
  app.run('for (const q of QUESTIONS.slice(1)) recordAnswer(q.id, q.answer, true)');
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(2))} }`);
  assert.match(app.run('planPanel()'), /1 question not seen yet\./);
});

test("the first answer of a new day takes the snapshot, so it counts towards today", () => {
  const app = load();
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(30))}, day: ${JSON.stringify(dayKey(-1))}, unseenAtStart: 999, freshCardsAtStart: 999 }`);
  app.run("recordAnswer(QUESTION_BY_ID.get('PLAN-01').id, [1], true)");
  assert.equal(app.run("saved.plan.day"), dayKey(0));
  assert.equal(app.run("saved.plan.unseenAtStart"), BANK, "counted before the answer");
  assert.equal(app.json("planState()").q.done, 1);

  app.run(`saved.plan.day = ${JSON.stringify(dayKey(-1))}`);
  app.run("startRecall('all'); revealCard(); gradeCard(true)");
  assert.equal(app.run("saved.plan.day"), dayKey(0), "a recall card also starts the day");
  assert.equal(app.run("saved.plan.freshCardsAtStart"), app.run("CARDS.length"));
});

test("a rejected date keeps focus, keeps what was typed, and shows the error in the panel", async () => {
  const app = load();
  app.run("S.mode = 'progress'");
  await saveDate(app, dayKey(-3));
  const html = app.run("planPanel()");
  assert.match(html, /id="planError"[^>]*>Choose today or a later date\./);
  assert.match(html, /aria-describedby="planError"/);
  assert.match(html, new RegExp('value="' + dayKey(-3) + '"'), "the typed value stays");
  assert.equal(app.run("S.status"), "", "not a page-level warning");
  await saveDate(app, dayKey(10));
  assert.doesNotMatch(app.run("planPanel()"), /planError/);
});

test("the date field submits on Enter through its form", () => {
  const app = load();
  assert.match(app.run("planPanel()"), /<form[^>]*data-plan-form/);
  app.run(`savePlanDate(${JSON.stringify(dayKey(12))})`);
  assert.equal(app.run("saved.plan.examDate"), dayKey(12));
});

test("todayKey is zero-padded local YYYY-MM-DD", () => {
  const app = load();
  assert.equal(app.run("todayKey(new Date(2026, 0, 5, 23, 59))"), "2026-01-05");
});

test("an empty day cell in the final week fails the build", () => {
  const md = readFileSync(path.join(exam, "12-exam-day.md"), "utf8");
  assert.match(parseFinalWeek(md.replace("| Day 0 |", "|  |")).errors.join(), /day cell/);
});

test("every recall card seen has its own line", () => {
  const app = load();
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(20))} }`);
  app.run("for (const c of CARDS) saved.cards[c.id] = { box: 1, due: Date.now() + 864e5, attempts: 1, wrongs: 0, lastAnswered: 1 }");
  assert.match(app.run("planPanel()"), /Every recall card seen\./);
});

/* ---------- source traps ---------- */

test("source traps come from 10-source-conflicts.md, rulings and confirmed claims alike", () => {
  const app = load();
  const traps = app.json("CARDS.filter(c => c.section === 'traps')");
  assert.equal(traps.length, 24);
  assert.deepEqual(app.json("CARD_SECTIONS.find(s => s.id === 'traps')"), { id: "traps", label: "Source traps", count: 24 });
  const slm = traps.find(c => /gpt-4\.1-nano/.test(c.front));
  assert.equal(slm.front, "Claim: «Small Language Models (e.g., `gpt-4.1-nano`)» What does the audit rule?");
  assert.match(slm.back, /^Wrong\. Answer \*\*Phi \/ Foundry Local\*\*/);
  assert.match(slm.back, /\(Conflict 1 in 10-source-conflicts\.md\)$/);
  const speech = traps.find(c => /Direct LLM speech translation/.test(c.front));
  assert.doesNotMatch(speech.back, /Learn this mapping/);
  assert.match(speech.back, /\(the full ruling has a table: Conflict 3 in 10-source-conflicts\.md\)$/);
  const right = traps.find(c => /Function calling does not execute your code/.test(c.front));
  assert.equal(right.back, "Right. Verified against Responses/function-calling contract.");
  assert.equal(traps.filter(c => c.back.startsWith("Right.")).length, 12);
  assert.ok(!traps.some(c => /\*\*(Claim|Ruling)/.test(c.front + c.back)));
  assert.match(app.run("S.recallSection = 'all'; recallHome()"), /data-value="traps"[^>]*>Source traps \(24\)/);
});

test("parseTraps reports a missing ruling, a short table, and a missing heading", () => {
  const md = readFileSync(path.join(exam, "10-source-conflicts.md"), "utf8");
  assert.deepEqual(parseTraps(md).errors, []);
  assert.match(parseTraps(md.replace(/\*\*Ruling:\*\* the range is not examinable[^\n]*/, "")).errors.join(), /conflict 11 has no ruling/);
  assert.match(parseTraps(md.replace(/\| Function calling does not execute[^\n]*\n/, "")).errors.join(), /11 body rows/);
  assert.match(parseTraps(md.replace("## Where the community sources are *right*", "## Elsewhere")).errors.join(), /table not found/);
  assert.match(parseTraps(md.replace(/^## Conflict 12 — /m, "## Note — ")).errors.join(), /found 11/);
});

test("a trap's front does not give away its answer", () => {
  const app = load();
  const traps = app.json("CARDS.filter(c => c.section === 'traps')");
  assert.ok(!traps.some(c => /\*"|"\*/.test(c.front)), "no italic quote wrappers");
  const semantic = traps.find(c => /Semantic Search/.test(c.front));
  assert.doesNotMatch(semantic.front, /as if they were alternatives/, "no audit commentary on the front");
  for (const c of traps) {
    const claim = c.front.match(/«(.*)»/)[1];
    assert.equal(c.id, "traps-" + fnvHash(claim), "ids come from the claim alone");
  }
});

test("parseTraps handles wrapped rulings and title emoji, and reports bad shapes", () => {
  const md = readFileSync(path.join(exam, "10-source-conflicts.md"), "utf8");
  const wrapped = parseTraps(md.replace("**Ruling:** the range is not examinable; the behaviour is.", "**Ruling:** the range is not examinable;\nthe behaviour is."));
  assert.match(wrapped.cards.find(c => /Temperature/.test(c.front)).back, /not examinable; the behaviour is\./);
  const emoji = parseTraps(md.replace("## Conflict 11 — Temperature range", "## Conflict 11 — 🌡️ Temperature range"));
  assert.match(emoji.cards.find(c => /Temperature/.test(c.front)).back, /^Minor\. /);
  assert.match(parseTraps(md.replace(/^## Conflict 11 — Temperature range 🟡 minor/m, "## Conflict 11 — Temperature range")).errors.join(), /conflict 11 heading has no verdict/);
  assert.match(parseTraps(md.replace(/^## Conflict 12 — /m, "## Conflict 12: ")).errors.join(), /does not match/);
  assert.match(parseTraps(md.replace("| Function calling does not execute your code | S4 |", "|  | S4 |")).errors.join(), /empty cell/);
  assert.match(parseTraps(md.replace("| Function calling does not execute your code | S4 |", "| Function calling does not execute your code | S4 | extra |")).errors.join(), /cells, expected 3/);
  const dup = md.replace("| Function calling does not execute your code |", "| Content filters check input **and** output |");
  assert.match(parseTraps(dup).errors.join(), /duplicate/);
});

function fnvHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

/* ---------- hands-on labs ---------- */

test("labs come from 11-labs.md, and bad shapes fail", () => {
  const app = load();
  const labs = app.json("DATA.labs");
  assert.equal(labs.length, 12);
  assert.deepEqual(labs[3], { id: "lab-4", n: 4, title: "Build the RAG pipeline by hand", domains: "Domains 2 and 5",
    examLink: "the single most common RAG question. Also \"why does the answer cite the wrong chunk\"." });
  assert.equal(labs[0].domains, "Domain 1");
  const md = readFileSync(path.join(exam, "11-labs.md"), "utf8");
  assert.deepEqual(parseLabs(md).errors, []);
  assert.match(parseLabs(md.replace(/^\*\*Exam link:\*\* tool selection[^\n]*/m, "")).errors.join(), /lab 6 has no exam link/);
  assert.match(parseLabs(md.replace("## Lab 7 — Function calling, and prove who executes it (domain 2)", "## Lab 7 — Function calling")).errors.join(), /does not match/);
  assert.match(parseLabs(md.replace("## Lab 3 —", "## Lab 30 —")).errors.join(), /out of order/);
});

test("the labs panel lists every lab and shows the done date", () => {
  const app = load();
  let html = app.run("labsPanel()");
  assert.match(html, /Hands-on labs/);
  assert.match(html, /0 of 12 done/);
  assert.equal(html.match(/type="checkbox"/g).length, 12);
  assert.match(html, /Lab 7 — Function calling, and prove who executes it/);
  assert.match(html.replace(/<[^>]+>/g, ""), /The steps and what to observe are in 11-labs\.md\./);
  app.run("toggleLab('lab-7', true)");
  html = app.run("labsPanel()");
  assert.match(html, /1 of 12 done/);
  assert.match(html, new RegExp('id="lab-7" checked'));
  assert.match(html, new RegExp("Done " + dayKey(0)));
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "Lab 7 marked done.");
  assert.match(app.run("progressView()"), /Skills to revisit[\s\S]*Hands-on labs/);
  app.run("toggleLab('lab-7', false)");
  assert.deepEqual(app.json("saved.labs"), {});
  assert.equal(JSON.parse(app.store.get("ai103.progress.v1")).labs["lab-7"], undefined);
});

test("labs survive sanitize, merge keeps the earlier date, and reset clears them", () => {
  const app = load();
  assert.deepEqual(app.json("sanitizeProgress({ v: 1, questions: {}, labs: { 'lab-1': '2026-10-01', 'lab-99': '2026-10-01', 'lab-2': 'yesterday' } }).labs"), { "lab-1": "2026-10-01" });
  assert.deepEqual(app.json("sanitizeProgress({ v: 1, questions: {} }).labs"), {});
  const merged = app.json(`mergeProgress(
    { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: { 'lab-1': '2026-10-05', 'lab-2': '2026-10-01' } },
    { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: { 'lab-1': '2026-10-02', 'lab-3': '2026-10-03' } }).labs`);
  assert.deepEqual(merged, { "lab-1": "2026-10-02", "lab-2": "2026-10-01", "lab-3": "2026-10-03" });
  app.run("toggleLab('lab-1', true); resetAllProgress()");
  assert.deepEqual(app.json("saved.labs"), {});
  const before = app.json("[weightedReadiness(), nextAction()]");
  app.run("toggleLab('lab-2', true)");
  assert.deepEqual(app.json("[weightedReadiness(), nextAction()]"), before);
});

test("a wrapped exam link is read whole, and the done date is described with its checkbox", () => {
  const md = readFileSync(path.join(exam, "11-labs.md"), "utf8");
  const wrapped = parseLabs(md.replace("**Exam link:** tool selection, function vs OpenAPI vs MCP, tracing.", "**Exam link:** tool selection,\nfunction vs OpenAPI vs MCP, tracing."));
  assert.equal(wrapped.labs[5].examLink, "tool selection, function vs OpenAPI vs MCP, tracing.");
  const app = load();
  app.run("toggleLab('lab-2', true)");
  assert.match(app.run("labsPanel()"), /aria-describedby="lab-2-meta lab-2-done"/);
  assert.match(app.run("labsPanel()"), /id="lab-2-done">Done /);
});

test('print always uses the light colour scheme, and import counts labs', async () => {
  const html = readFileSync(path.join(site, 'quiz.html'), 'utf8');
  const print = html.slice(html.indexOf('@media print'));
  assert.ok(print.slice(0, 200).replace(/\s/g, '').startsWith("@mediaprint{html[data-theme]{color-scheme:light"));
  const app = load();
  app.run('saved.labs = { "lab-1": "2026-10-01" }');
  assert.ok(app.run('importSummary()').endsWith("1 lab(s) done"));
});

/* ---------- pace practice ---------- */

function paceApp() {
  const app = load();
  app.run("globalThis.__now = 1e12; Date.now = () => globalThis.__now");
  app.run("S.mode = 'practice'; S.practice = { queue: QUESTIONS.slice(0, 3), idx: 0, picked: [], guessed: false, submitted: false, answers: {}, finished: false }");
  return app;
}
const tickBy = (app, secs) => app.run(`globalThis.__now += ${secs * 1000}; paceTick()`);

test("Pace counts time on the question, through re-renders, and pauses when hidden or away", async () => {
  const app = paceApp();
  await app.click({ act: "pace" });
  assert.equal(app.run("S.pace"), true);
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "Pace on.");
  assert.match(app.run("practiceView()"), /id="paceClock"[^>]*>0:00</);
  tickBy(app, 30);
  assert.equal(app.run("paceSeconds()"), 30);
  app.run("togglePick(0)");                 // a pick re-renders; time must survive
  tickBy(app, 10);
  assert.equal(app.run("paceSeconds()"), 40);

  app.run("document.hidden = true"); app.fire("visibilitychange");
  app.run("globalThis.__now += 600000");
  app.run("document.hidden = false"); app.fire("visibilitychange");
  assert.equal(app.run("paceSeconds()"), 40, "hidden time is not counted");
  tickBy(app, 5);
  assert.equal(app.run("paceSeconds()"), 45, "and it resumes");

  app.run("setMode('progress')");
  app.run("globalThis.__now += 300000");
  app.run("setMode('practice')");
  assert.equal(app.run("paceSeconds()"), 45, "away time is not counted");

  await app.click({ act: "pace" });        // off
  app.run("globalThis.__now += 100000");
  await app.click({ act: "pace" });        // on again, same question
  assert.equal(app.run("paceSeconds()"), 45, "time already counted is kept");
});

test("over 90 seconds warns once, and submit stores the seconds", async () => {
  const app = paceApp();
  await app.click({ act: "pace" });
  tickBy(app, 90);
  assert.doesNotMatch(app.run("practiceView()"), /Over 90 s/);
  app.run("announce('')");
  tickBy(app, 1);
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "Over 90 seconds. Answer and move on.");
  assert.match(app.run("practiceView()"), /class="timer warning" id="paceClock"[^>]*>1:31</);
  assert.match(app.run("practiceView()"), /Over 90 s: answer and move on/);
  app.run("announce('')");
  tickBy(app, 5);
  app.run("render()");
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "", "announced once per question");

  app.run("S.practice.picked = QUESTIONS[0].answer.slice(); submitAnswer()");
  assert.equal(app.run("S.practice.answers[QUESTIONS[0].id].secs"), 96);
  assert.doesNotMatch(app.run("practiceView()"), /id="paceClock"/, "no timer after submitting");
  app.run("advance()");
  assert.equal(app.run("paceSeconds()"), 0, "the next question starts at zero");
  assert.equal(app.run("S.practice.paceWarned"), false);
  assert.ok(!JSON.stringify(JSON.parse(app.store.get("ai103.progress.v1"))).includes("secs"), "time is never saved");
});

test("the summary reports pace, slowest first, and Clear all keeps Pace on", async () => {
  const app = paceApp();
  await app.click({ act: "pace" });
  const answer = secs => { tickBy(app, secs); app.run("S.practice.picked = S.practice.queue[S.practice.idx].answer.slice(); submitAnswer(); advance()"); };
  answer(20); answer(120); answer(95);
  const html = app.run("practiceSummary(S.practice)");
  assert.match(html, /Average 78 s per question · 2 over 90 s · exam budget is 107 s per question\./);
  const ids = app.json("QUESTIONS.slice(0, 3).map(q => q.id)");
  assert.ok(html.indexOf(ids[1] + " · 120 s") < html.indexOf(ids[2] + " · 95 s"), "slowest first");
  assert.match(html, new RegExp('data-act="practise-missed" data-ids="' + ids[1] + '"'));

  const none = load();
  none.run("S.mode = 'practice'; S.practice = { queue: QUESTIONS.slice(0, 1), idx: 0, picked: [], submitted: false, answers: {}, finished: false }");
  none.run("S.practice.picked = QUESTIONS[0].answer.slice(); submitAnswer(); advance()");
  assert.equal(none.run("Object.keys(S.practice.answers).length"), 1);
  assert.equal(none.run("'secs' in Object.values(S.practice.answers)[0]"), false);
  assert.doesNotMatch(none.run("practiceSummary(S.practice)"), /Average/, "no pace line without timed answers");

  const keep = paceApp();
  await keep.click({ act: "pace" });
  await keep.click({ act: "clear-filters" });
  assert.equal(keep.run("S.pace"), true);
});

test("Pace never touches the exam clock, and only Practice shows it", async () => {
  const app = paceApp();
  app.run("startExam(); var examHandle = clockHandle; S.mode = 'practice'; S.practice = { queue: QUESTIONS.slice(0, 2), idx: 0, picked: [], submitted: false, answers: {}, finished: false }");
  await app.click({ act: "pace" });
  tickBy(app, 3);
  app.run("setMode('progress')");
  assert.equal(app.run("clockHandle === examHandle"), true);

  const drill = paceApp();
  drill.run("S.pace = true; S.practice.paceSpent = 7000; recordAnswer(QUESTIONS[0].id, [], false); startDrill()");
  assert.doesNotMatch(drill.run("drillView()"), /paceClock/);
  drill.run("S.drill.picked = S.drill.queue[0].answer.slice(); submitAnswer(); advance()");
  assert.equal(drill.run("'secs' in Object.values(S.drill.answers)[0]"), false, "Drill answers are never timed");
  assert.equal(drill.run("S.practice.paceSpent"), 7000, "Drill leaves Practice time alone");
});

test("a stopped timer never announces the 90-second warning", async () => {
  const app = paceApp();
  await app.click({ act: "pace" });
  app.run("globalThis.__now += 91000");   // crosses 90 s between ticks
  app.run("S.practice.picked = QUESTIONS[0].answer.slice(); submitAnswer(); announce('')");
  app.run("document.hidden = true"); app.fire("visibilitychange");
  app.run("document.hidden = false"); app.fire("visibilitychange");
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "");
});

/* ---------- weakest domains in the final week ---------- */

test("weakest domains come from the newest exam, else lifetime accuracy, ties in domain order", () => {
  const app = load();
  assert.deepEqual(app.json("weakestDomains(2)").ids, [], "nothing answered");
  app.run("recordAnswer(QUESTION_BY_ID.get('VIS-01').id, [9], false); recordAnswer(QUESTION_BY_ID.get('TXT-01').id, [9], false); recordAnswer(QUESTION_BY_ID.get('PLAN-01').id, [1], true)");
  let w = app.json("weakestDomains(2)");
  assert.deepEqual(w.ids, ["vision", "text"], "both 0%, so DOMAINS order");
  assert.equal(w.basis, "from all your answers so far");
  const at = new Date(2026, 9, 20, 10).getTime();
  app.run(`saved.exams = [{ at: 1, correct: 1, total: 2, answered: 2, domains: { plan: [0, 1] }, missed: [], expiredAway: false },
    { at: ${at}, correct: 30, total: 51, answered: 51, domains: { plan: [10, 14], genai: [9, 17], vision: [6, 7], text: [3, 7], info: [3, 6] }, missed: [], expiredAway: false }]`);
  w = app.json("weakestDomains(2)");
  assert.deepEqual(w.ids, ["text", "info"]);
  assert.equal(w.basis, "from your exam on 2026-10-20");
});

test("day −6 and day −5 name the weakest domains, pages and labs", () => {
  const app = load();
  const at = (days) => app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(days))} }`);
  at(6);
  assert.match(app.run("planPanel()"), /Answer some questions or sit an exam to see your weakest domains\./);
  app.run(`saved.exams = [{ at: ${new Date(2026, 9, 20, 10).getTime()}, correct: 30, total: 51, answered: 51, domains: { plan: [10, 14], genai: [9, 17], vision: [2, 7], text: [3, 7], info: [5, 6] }, missed: [], expiredAway: false }]`);
  assert.match(app.run("planPanel()").replace(/<[^>]+>/g, ""), /Your two weakest: Computer vision \(05-computer-vision\.md\), Text analysis and speech \(06-language-speech\.md\), from your exam on 2026-10-20\./);
  at(5);
  app.run("saved.labs = { 'lab-10': '2026-10-01' }");
  assert.match(app.run("planPanel()"), /Your weakest: Computer vision, from your exam on 2026-10-20\. Labs that cover it: Lab 8, Lab 10 ✓, Lab 12\./);
  app.run("saved.exams[0].domains = { text: [0, 7] }");
  assert.match(app.run("planPanel()"), /Your weakest: Text analysis and speech[^.]*\. Labs that cover it: Lab 11\./);
  app.run("DATA.labs.splice(0, DATA.labs.length)");
  assert.match(app.run("planPanel()").replace(/<[^>]+>/g, ""), /No lab in 11-labs\.md covers it\./);
  at(3);
  assert.doesNotMatch(app.run("planPanel()"), /weakest:/);
});

test("an empty newest attempt is skipped, perfect domains are never weak, and genai pages join with and", () => {
  const app = load();
  const at = new Date(2026, 9, 20, 10).getTime();
  app.run(`saved.exams = [
    { at: ${at}, correct: 30, total: 51, answered: 51, domains: { plan: [10, 14], genai: [5, 17], vision: [5, 7], text: [3, 7], info: [6, 6] }, missed: [], expiredAway: false },
    { at: ${at + 864e5}, correct: 0, total: 51, answered: 0, domains: { plan: [0, 14], genai: [0, 17], vision: [0, 7], text: [0, 7], info: [0, 6] }, missed: [], expiredAway: true }]`);
  const w = app.json("weakestDomains(2)");
  assert.deepEqual(w.ids, ["genai", "text"], "the unanswered attempt is skipped");
  assert.equal(w.basis, "from your exam on 2026-10-20");
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(6))} }`);
  assert.match(app.run("planPanel()").replace(/<[^>]+>/g, ""), /Generative AI and agents \(03-generative-ai-apps\.md and 04-agents\.md\)/);

  app.run("saved.exams = [{ at: 5, correct: 6, total: 6, answered: 6, domains: { info: [6, 6] }, missed: [], expiredAway: false }]");
  assert.deepEqual(app.json("weakestDomains(2)"), { ids: [], basis: "from your exam on " + app.run("todayKey(new Date(5))"), perfect: true });
  assert.match(app.run("planPanel()"), /Every domain you answered was fully right, from your exam on [\d-]+\. Use today for your weakest skills on Progress\./);
});

test("the lifetime path compares unrounded ratios and never calls a partial domain perfect", () => {
  const app = load();
  const answer = (id, right) => app.run(`recordAnswer(${JSON.stringify(id)}, ${right ? "QUESTION_BY_ID.get(" + JSON.stringify(id) + ").answer" : "[9]"}, ${right})`);
  answer("VIS-01", true); answer("VIS-02", false);                       // vision 50%
  answer("TXT-01", true); answer("TXT-02", true); answer("TXT-03", false); // text 67%
  answer("PLAN-01", true);                                                // plan 100%
  const w = app.json("weakestDomains(2)");
  assert.deepEqual(w, { ids: ["vision", "text"], basis: "from all your answers so far" });
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(6))} }`);
  assert.match(app.run("planPanel()"), /Your two weakest: Computer vision/);
  app.run("saved.questions = {}");
  answer("PLAN-01", true);
  assert.match(app.run("planPanel()"), /Every domain you answered was fully right, from all your answers so far\./);
});

/* ---------- cross-feature fixes ---------- */

test("Practise new questions is hidden while an exam is live", () => {
  const app = load();
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(20))} }`);
  assert.match(app.run("planPanel()"), /data-act="plan-new"/);
  app.run("startExam()");
  assert.doesNotMatch(app.run("planPanel()"), /data-act="plan-new"/);
});

test("a typed exam date survives a re-render before it is saved", () => {
  const app = load();
  const el = { id: "planDate", value: dayKey(30), dataset: {}, matches: () => false };
  for (const fn of app.run("document.querySelector('#app')").listeners.input ?? []) fn({ target: el });
  assert.equal(app.run("S.planDraft"), dayKey(30));
  app.run("toggleLab('lab-1', true)");
  assert.match(app.run("planPanel()"), new RegExp('value="' + dayKey(30) + '"'));
  app.run(`savePlanDate(${JSON.stringify(dayKey(30))})`);
  assert.equal(app.run("S.planDraft"), null);
});

test("merge keeps an exam date that is still ahead over one that has passed", () => {
  const app = load();
  const plan = (a, b) => app.json(`mergeProgress(
    { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: ${JSON.stringify(a)}, labs: {} },
    { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: ${JSON.stringify(b)}, labs: {} }).plan`);
  assert.deepEqual(plan({ examDate: dayKey(20) }, { examDate: dayKey(-30) }), { examDate: dayKey(20) }, "a passed incoming date does not win");
  assert.deepEqual(plan({ examDate: dayKey(20) }, { examDate: dayKey(25) }), { examDate: dayKey(25) }, "both ahead: incoming wins");
  assert.deepEqual(plan({ examDate: dayKey(-5) }, { examDate: dayKey(-30) }), { examDate: dayKey(-30) }, "both passed: incoming wins");
  assert.deepEqual(plan({}, { examDate: dayKey(-3) }), { examDate: dayKey(-3) });
});

/* ---------- exam results compared with the previous attempt ---------- */

function finishWith(app, history, rightIdx) {
  app.run(`saved.exams = ${JSON.stringify(history)}`);
  app.run("startExam()");
  app.run(`(${JSON.stringify(rightIdx)}).forEach(i => { const q = S.exam.queue[Math.abs(i)]; S.exam.picks[q.id] = i < 0 ? [(q.answer[0] + 1) % q.options.length] : q.answer.slice(); })`);
  app.run("finishExam()");
  return visible(app.run("examResults(S.exam)"));
}
/* Reduces the delta markup to what is seen: the sign stays, the hidden up/down words go. */
const visible = html => html.replace(/<span class="sr-only">[^<]*<\/span>/g, "").replace(/<span aria-hidden="true">([^<]*)<\/span>/g, "$1");
const prev = (correct, domains, at = new Date(2026, 9, 1, 9).getTime(), answered = 51) =>
  ({ at, correct, total: 51, answered, domains, missed: [], expiredAway: false });

test("results compare the overall score with the previous answered attempt", () => {
  const all = Array.from({ length: 56 }, (_, i) => i);
  let html = finishWith(load(), [prev(20, { plan: [5, 14] })], all);           // 100% vs 39%
  assert.match(html, /\+61 points since your attempt on 2026-10-01\./);
  html = finishWith(load(), [prev(51, { plan: [14, 14] })], [-1]);            // 0% vs 100%
  assert.match(html, /−100 points since your attempt on 2026-10-01\./);
  html = finishWith(load(), [prev(0, { plan: [0, 14] }, undefined, 10)], [-1]); // 0% vs 0%
  assert.match(html, /Same score as your attempt on 2026-10-01\./);
  html = finishWith(load(), [], all);
  assert.doesNotMatch(html, /since your attempt|Same score|vs last|same as last/);
});

test("domain rows show the change, skip absent domains, and skip an unanswered previous attempt", () => {
  const all = Array.from({ length: 56 }, (_, i) => i);
  const history = [
    prev(30, { plan: [7, 14], genai: [17, 17] }),
    prev(0, { plan: [0, 14], genai: [0, 17], vision: [0, 7], text: [0, 7], info: [0, 6] }, new Date(2026, 9, 2, 9).getTime(), 0),
  ];
  const html = finishWith(load(), history, all);
  assert.match(html, /since your attempt on 2026-10-01/, "the unanswered attempt is skipped");
  assert.match(html, /Plan and manage<br><span class="tiny muted">14\/14 · all-time [^<]* · \+50 vs last/);
  assert.match(html, /Generative AI and agents<br><span class="tiny muted">17\/17 · all-time [^<]* · same as last/);
  assert.doesNotMatch(html, /Computer vision<br><span class="tiny muted">7\/7 · all-time [^<]* ·/, "absent from the previous attempt");
});

test("the comparison is anchored to the attempt on screen, not the newest entry", () => {
  const app = load();
  assert.match(finishWith(app, [prev(20, { plan: [5, 14] })], [-1]), /−39 points since your attempt on 2026-10-01\./);
  app.run(`saved.exams.push(${JSON.stringify(prev(51, { plan: [14, 14] }, Date.now() + 864e5))})`);  // e.g. merged from another device
  assert.match(visible(app.run("examResults(S.exam)")), /−39 points since your attempt on 2026-10-01\./);
});

test("an untouched shown attempt gets no comparison", () => {
  const html = finishWith(load(), [prev(30, { plan: [7, 14] })], []);
  assert.equal((html.match(/since your attempt|Same score|vs last|same as last/g) || []).length, 0);
});

test("the comparison stays fixed while results are open, uses the latest timestamp, and is read as up or down", () => {
  const app = load();
  const a = prev(20, { plan: [5, 14] }, new Date(2026, 9, 1, 9).getTime());
  const b = prev(30, { plan: [9, 14] }, new Date(2026, 9, 3, 9).getTime());
  // b is listed first but is newer: the latest timestamp wins, not list order.
  let html = finishWith(app, [b, a], [-1]);
  assert.match(html, /since your attempt on 2026-10-03/);
  // an earlier attempt arriving late (another tab) does not change the open screen
  app.run(`saved.exams.push(${JSON.stringify(prev(51, { plan: [14, 14] }, new Date(2026, 9, 4, 9).getTime()))}); saved.exams.sort((x, y) => x.at - y.at)`);
  html = app.run("examResults(S.exam)");
  assert.match(html, /since your attempt on 2026-10-03/);
  assert.match(html, /<span class="sr-only">down 59<\/span>/);
  assert.doesNotMatch(html, /describes this attempt only/);
  assert.match(html, /not a prediction of your official exam score/);
});

test("an exam that expired while away is compared too", () => {
  const app = load();
  const ids = app.json("QUESTIONS.filter(q => q.domain === 'plan').slice(0, 14).map(q => q.id)");
  const first = app.json(`QUESTION_BY_ID.get(${JSON.stringify(ids[0])}).answer`);
  const history = [prev(20, { plan: [5, 14] })];
  const away = load({
    "ai103.progress.v1": JSON.stringify({ v: 1, questions: {}, cases: {}, exams: history }),
    "ai103.exam.v1": JSON.stringify({ v: 1, ids, picks: { [ids[0]]: first }, flags: {}, idx: 0, recorded: {}, dwell: {}, endsAt: Date.now() - 1000 }),
  });
  assert.equal(away.run("S.exam.finished"), true);
  assert.match(visible(away.run("examResults(S.exam)")), /−32 points since your attempt on 2026-10-01\./);
});

/* ---------- audit regressions ---------- */

test("an exam records the final answer at commit, not the first one picked", () => {
  const app = load();
  app.run("startExam(); S.exam.idx = S.exam.queue.findIndex(q => q.type === 'single')");
  const id = app.run("S.exam.queue[S.exam.idx].id");
  app.run(`(() => {
    const q = S.exam.queue[S.exam.idx];
    togglePick((q.answer[0] + 1) % q.options.length);
    togglePick(q.answer[0]);
    advanceExam();
  })()`);

  const rec = app.json(`saved.questions[${JSON.stringify(id)}]`);
  assert.equal(rec.attempts, 1, "recorded once");
  assert.deepEqual(rec.lastPicked, app.json(`S.exam.queue.find(q => q.id === ${JSON.stringify(id)}).answer`), "the answer left selected is recorded");
  assert.equal(rec.lastCorrect, true);
});

test("resetting history inside a drill clears that question instead of pre-submitting the next", () => {
  const app = load();
  const first = app.json("QUESTIONS[0].id");
  const second = app.json("QUESTIONS[1].id");
  app.run(`saved.questions[${JSON.stringify(first)}] = { box: 0, due: 0, attempts: 1, wrongs: 1, lastPicked: [0], lastAnswered: 1, lastCorrect: false, lastGuessed: false, note: '' }`);
  app.run(`S.drill = { queue: [QUESTION_BY_ID.get(${JSON.stringify(first)}), QUESTION_BY_ID.get(${JSON.stringify(second)})], idx: 0, picked: [0], guessed: false, submitted: true, answers: {}, requeued: {}, firstTry: {}, firstPick: {}, firstGuessed: {}, finished: false }; S.mode = 'drill'`);

  app.run(`resetHistory(${JSON.stringify(first)})`);

  assert.equal(app.run("S.drill.queue.length"), 1);
  assert.equal(app.run(`S.drill.queue[S.drill.idx].id === ${JSON.stringify(second)}`), true);
  assert.equal(app.run("S.drill.submitted"), false, "the next question is not shown as already answered");
  assert.deepEqual(app.json("S.drill.picked"), []);
});

test("reset all progress clears the live exam snapshot too", () => {
  const app = load();
  app.run("startExam(); togglePick(0)");
  assert.equal(app.store.has("ai103.exam.v1"), true);

  app.run("resetAllProgress()");

  assert.equal(app.run("S.exam"), null);
  assert.equal(app.store.has("ai103.exam.v1"), false);
  assert.equal(app.run("saved.exams.length"), 0);
});

test("corrupt saved progress starts clean, keeps a copy, and is not reported as blocked storage", () => {
  const raw = '{"v":1,"questions":{';
  const app = load({ "ai103.progress.v1": raw });

  assert.equal(app.run("storageOk"), true);
  assert.deepEqual(app.json("saved"), { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {}, read: {}, activity: {}, trend: {}, goal: 0, stars: {}, reserve: { at: 0, ids: [], caseId: "" } });
  assert.equal(app.store.get("ai103.progress.v1.corrupt"), raw);
  assert.match(app.run("storageBanner()"), /could not be read/);
  assert.doesNotMatch(app.run("storageBanner()"), /blocks local storage/);
});

test("a second tab's exam answers are adopted instead of overwritten", () => {
  const app = load();
  app.run("startExam()");
  const id = app.run("S.exam.queue[0].id");
  const snapshot = {
    v: 1,
    ids: app.json("S.exam.queue.map(q => q.id)"),
    picks: { [id]: [1] },
    flags: {},
    idx: 0,
    recorded: {},
    dwell: {},
    endsAt: app.run("S.exam.endsAt"),
  };

  app.winFire("storage", { key: "ai103.exam.v1", newValue: JSON.stringify(snapshot) });

  assert.deepEqual(app.json("S.exam.picks"), { [id]: [1] });
});

test("an exam ended in another tab is not recorded a second time here", () => {
  const app = load();
  app.run("startExam(); togglePick(0)");

  app.winFire("storage", { key: "ai103.exam.v1", newValue: null });

  assert.equal(app.run("S.exam"), null);
  assert.equal(app.run("saved.exams.length"), 0);
  assert.match(app.run("S.status"), /ended in another tab/);
});

test("Import asks before replacing all progress", async () => {
  const app = load();
  app.run("ask = () => Promise.resolve(false); pickFile = () => { S.status = 'picked'; }");
  await app.click({ act: "import" });
  assert.equal(app.run("S.status"), "", "cancelled replace does nothing");

  app.run("ask = () => Promise.resolve(true)");
  await app.click({ act: "import" });
  assert.equal(app.run("S.status"), "picked", "confirmed replace opens the picker");
});

test("changing a committed exam answer corrects the one practice record", async () => {
  const app = load();
  app.run("startExam(); S.exam.idx = S.exam.queue.findIndex((q, i) => i > 0 && q.type === 'single')");
  const id = app.run("S.exam.queue[S.exam.idx].id");
  app.run(`(() => { const q = S.exam.queue[S.exam.idx]; togglePick((q.answer[0] + 1) % q.options.length); advanceExam(); })()`);
  assert.equal(app.json(`saved.questions[${JSON.stringify(id)}].lastCorrect`), false);
  assert.equal(app.json(`saved.questions[${JSON.stringify(id)}].wrongs`), 1);

  await app.click({ act: "prev" });
  app.run(`(() => { const q = S.exam.queue[S.exam.idx]; togglePick(q.answer[0]); advanceExam(); })()`);

  const rec = app.json(`saved.questions[${JSON.stringify(id)}]`);
  assert.equal(rec.attempts, 1, "the same attempt is amended, not counted twice");
  assert.equal(rec.lastCorrect, true);
  assert.equal(rec.wrongs, 0, "the miss is undone");
  assert.equal(rec.box, 1, "the schedule follows the answer left selected");
});

test("a live exam outranks a resumable drill in the next action", () => {
  const app = load();
  app.run("S.drill = { queue: [QUESTIONS[0]], idx: 0, picked: [], guessed: false, submitted: false, answers: {}, requeued: {}, firstTry: {}, firstPick: {}, firstGuessed: {}, finished: false }");
  app.run("startExam()");

  assert.equal(app.run("nextAction().mode"), "exam");
});

test("confirming a dialog sends focus to the heading the re-render creates", () => {
  const app = load();
  const focusTarget = app.run("(() => { pendingFocus = null; const p = ask({ title: 'x', text: 'y', ok: 'z' }); $('#askOk').onclick(); return pendingFocus; })()");
  assert.equal(focusTarget, "#pageHeading");
  assert.equal(app.run("pendingFocus"), "#pageHeading", "focus is applied by the caller's next render");
  assert.match(app.run("progressView()"), /<h1 id="pageHeading" tabindex="-1">/, "the Progress heading can receive that focus");
});

test("an exam snapshot save cannot hide a failed progress save", () => {
  const app = load();
  app.run("const realSet = localStorage.setItem; localStorage.setItem = (k, v) => { if (k === KEY_PROGRESS) throw new Error('full'); return realSet(k, v); }");
  app.run("recordAnswer(QUESTIONS[0].id, [0], false)");
  assert.equal(app.run("progressOk"), false);
  assert.match(app.run("storageBanner()"), /blocks local storage/);

  app.run("startExam()");   // the exam snapshot writes successfully
  assert.equal(app.run("storageOk"), true);
  assert.equal(app.run("progressOk"), false);
  assert.match(app.run("storageBanner()"), /could not save your progress/);
});

test("the build rejects data the app would crash on", () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "ai103-build-"));
  try {
    cpSync(ROOT, tmp, { recursive: true, filter: p => !p.split(path.sep).includes(".git") });
    const file = path.join(tmp, "exams", "ai103", "q-extra3.json");
    const list = JSON.parse(readFileSync(file, "utf8"));
    list.push({ id: "BAD ID", domain: "plan", type: "single", options: ["a", "b"], answer: [0], explanation: "x".repeat(40) });
    writeFileSync(file, JSON.stringify(list));

    let stderr = "";
    try {
      execFileSync(process.execPath, [path.join(tmp, "engine", "build-quiz.mjs")], { cwd: tmp, stdio: "pipe" });
    } catch (e) {
      stderr = String(e.stderr);
    }
    assert.match(stderr, /id may only use letters, digits, dot, underscore and hyphen/);
    assert.match(stderr, /missing stem/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- blueprint coverage ---------- */

test("skill coverage counts every blueprint skill and every question", () => {
  const app = load();
  const rows = app.json("skillCoverage()");
  assert.equal(rows.length, SKILLS);
  assert.equal(rows.reduce((n, r) => n + r.total, 0), BANK);
  assert.equal(rows.reduce((n, r) => n + r.seen, 0), 0);

  const q = app.json("QUESTIONS[0]");
  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true)");
  const after = app.json("skillCoverage()");
  const row = after.find(r => r.domain === q.domain && r.skill === q.skill);
  assert.equal(row.seen, 1);
  assert.equal(row.attempts, 1);
  assert.equal(row.wrongs, 0);
});

test("a gap set is breadth-first across untested skills and only unseen questions", () => {
  const app = load();
  const queue = app.json("gapQueue()");
  assert.equal(queue.length, 20);
  assert.equal(new Set(queue.map(q => q.id)).size, 20);
  assert.equal(new Set(queue.map(q => q.domain + "|" + q.skill)).size, 20, "one question per skill in the first pass");
  assert.equal(queue[0].domain, "genai", "the first tie goes to the highest-weight domain");

  app.run("saved.questions = {}; for (const q of QUESTIONS) if (q.skill === 'RBAC') saved.questions[q.id] = { attempts: 1, wrongs: 0, box: 0, due: 0, lastCorrect: true, lastAnswered: 1 };");
  const all = app.json(`gapQueue(${BANK})`);
  assert.equal(all.length, BANK - bank.filter(q => q.skill === "RBAC").length, "RBAC is fully seen and skipped");
  assert.ok(!all.some(q => q.skill === "RBAC"));
});

test("a fully seen bank has no gap set and says so", () => {
  const app = load();
  app.run("saved.questions = Object.fromEntries(QUESTIONS.map(q => [q.id, { attempts: 1, wrongs: 0, box: 0, due: 0, lastCorrect: true, lastAnswered: 1 }]))");
  assert.equal(app.json("gapQueue()").length, 0);
  const html = app.run("progressView()");
  assert.match(html, /Every skill in the bank has at least one answer/);
  assert.doesNotMatch(html, /gap-set/);
});

test("Progress shows blueprint coverage, per-domain counts and the gap button", () => {
  const app = load();
  const html = app.html();
  assert.match(html, /Blueprint coverage/);
  assert.ok(html.indexOf("Skills to revisit") < html.indexOf("Blueprint coverage"), "coverage sits after Skills to revisit");
  assert.match(html, /A coverage gap is not a score\. It is a list of what the bank has not asked you yet\./);
  assert.match(html, new RegExp("0 of " + SKILLS + " skills practised"));
  assert.match(html, new RegExp("Never tried \\(" + SKILLS + " skills\\)"));
  assert.match(html, /Practise 20 gap questions/);
  assert.match(html, /<button class="btn w-full mt-3.5" type="button" data-act="gap-set">Practise 20 gap questions<\/button>/);
  assert.match(html, /data-act="skill"/);
  assert.match(html, /<button class="chip" type="button" data-act="skill" data-domain="plan" data-skill="Architecture">Architecture \(2\)<\/button>/);
  assert.match(html, /aria-label="Skills practised" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"/);
  const planSkills = new Set(bank.filter(q => q.domain === "plan").map(q => q.skill)).size;
  assert.match(html, new RegExp(`Plan and manage</span>\\s*<span class="muted">0/${planSkills} skills · 0/${byDomainCount("plan")} questions`));

  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true)");
  const after = app.run("progressView()");
  assert.match(after, new RegExp("1 of " + SKILLS + " skills practised"));
  assert.match(after, new RegExp("Never tried \\(" + (SKILLS - 1) + " skills\\)"));
  assert.match(after, /aria-label="Skills practised" aria-valuemin="0" aria-valuemax="100" aria-valuenow="1"/, "the bar rounds 1/SKILLS to a whole percent");
});

test("the gap button starts a practice set and reports what it did", async () => {
  const app = load();
  await app.click({ act: "gap-set" });
  assert.equal(app.run("S.mode"), "practice");
  assert.equal(app.json("S.practice.queue.length"), 20);
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)").sort(), app.json("gapQueue().map(q => q.id)").sort(),
    "the button starts the breadth-first gap set, not 20 arbitrary unseen questions");
  assert.match(app.run("S.status"), /^Gap set: 20 questions from your least-covered skills\.$/);
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), app.run("S.status"), "the same sentence is announced");

  const empty = load();
  empty.run("saved.questions = Object.fromEntries(QUESTIONS.map(q => [q.id, { attempts: 1, wrongs: 0, box: 0, due: 0, lastCorrect: true, lastAnswered: 1 }]))");
  await empty.click({ act: "gap-set" });
  assert.equal(empty.run("S.mode"), "progress", "an empty gap set leaves the screen alone");
  assert.equal(empty.run("S.status"), "", "an empty gap set sets no status");
});

test("a partially seen skill keeps only its unseen question, and a full gap outranks it", () => {
  const app = load();
  const ids = app.json("QUESTIONS.filter(q => q.skill === 'RBAC').map(q => q.id)");
  const last = ids.length - 1;
  assert.ok(last >= 4);
  app.run(`saved.questions = {}; for (const id of ${JSON.stringify(ids.slice(0, last))}) saved.questions[id] = { attempts: 1, wrongs: 0, box: 0, due: 0, lastCorrect: true, lastAnswered: 1 };`);

  const queue = app.json(`gapQueue(${BANK})`);
  assert.equal(queue.length, BANK - last, "one RBAC question remains");
  assert.deepEqual(queue.filter(q => q.skill === "RBAC").map(q => q.id), [ids[last]]);
  assert.equal(new Set(queue.map(q => q.id)).size, queue.length);
  assert.ok(queue.findIndex(q => q.skill === "Accessibility") < queue.findIndex(q => q.skill === "RBAC"),
    "an unseen lighter skill comes before a nearly covered heavier one");
});

test("gap ordering compares the seen ratio, not the raw seen count", () => {
  const app = load();
  const rbac = app.json("QUESTIONS.filter(q => q.skill === 'RBAC').map(q => q.id)");
  // Any skill with exactly two questions will do; the bank grows, so none is hard-coded.
  const bySkill = {};
  for (const q of bank) bySkill[q.skill] = (bySkill[q.skill] || 0) + 1;
  const pairSkill = Object.keys(bySkill).find(s => bySkill[s] === 2);
  assert.ok(pairSkill, "the bank has a two-question skill");
  const fine = app.json(`QUESTIONS.filter(q => q.skill === ${JSON.stringify(pairSkill)}).map(q => q.id)`);
  assert.ok(rbac.length >= 5);
  assert.equal(fine.length, 2);
  const seen = [...rbac.slice(0, 2), ...fine.slice(0, 1)];   // RBAC 2/5 = .4 or less, the pair skill 1/2 = .5
  app.run(`saved.questions = {}; for (const id of ${JSON.stringify(seen)}) saved.questions[id] = { attempts: 1, wrongs: 0, box: 0, due: 0, lastCorrect: true, lastAnswered: 1 };`);

  const queue = app.json(`gapQueue(${BANK})`);
  assert.ok(queue.findIndex(q => q.skill === "RBAC") < queue.findIndex(q => q.skill === pairSkill),
    "the lower ratio wins even though it has more raw answers");
});

test("coverage rows and within-skill gap questions keep their documented order", () => {
  const app = load();
  const order = { plan: 0, genai: 1, vision: 2, text: 3, info: 4 };
  const rows = app.json("skillCoverage()");
  for (let i = 1; i < rows.length; i++){
    const a = rows[i - 1], b = rows[i];
    const cmp = order[a.domain] - order[b.domain] || a.skill.localeCompare(b.skill);
    assert.ok(cmp <= 0, `${a.domain}|${a.skill} must come before ${b.domain}|${b.skill}`);
  }

  const rbac = app.json("QUESTIONS.filter(q => q.skill === 'RBAC').map(q => q.id)");
  app.run("saved.questions = Object.fromEntries(QUESTIONS.filter(q => q.skill !== 'RBAC').map(q => [q.id, { attempts: 1, wrongs: 0, box: 0, due: 0, lastCorrect: true, lastAnswered: 1 }]))");
  assert.deepEqual(app.json("gapQueue(10)").map(q => q.id), rbac, "the only gaps are RBAC, in id order");
});

test("one remaining gap uses singular copy", async () => {
  const app = load();
  const ids = app.json("QUESTIONS.map(q => q.id)");
  app.run(`saved.questions = Object.fromEntries(${JSON.stringify(ids.slice(0, -1))}.map(id => [id, { attempts: 1, wrongs: 0, box: 0, due: 0, lastCorrect: true, lastAnswered: 1 }]))`);

  assert.match(app.run("progressView()"), /Practise 1 gap question</);
  await app.click({ act: "gap-set" });
  assert.equal(app.json("S.practice.queue.length"), 1);
  assert.equal(app.run("S.status"), "Gap set: 1 question from your least-covered skills.");
});

/* ---------- exam pace ---------- */

test("exam pace compares the answered count with the 107-second budget", () => {
  const app = load();
  app.run("startExam(); S.exam.endsAt = 6000000;");
  const onPace = app.json("examPace(S.exam, 0)");
  assert.equal(onPace.label, "On pace");
  assert.equal(onPace.detail, "107 s per unanswered question");
  assert.equal(onPace.cls, "good");

  app.run("S.exam.picks = Object.fromEntries(S.exam.queue.slice(0, 10).map(q => [q.id, [0]]))");
  const ahead = app.json("examPace(S.exam, 600000)");
  assert.equal(ahead.label, "+8 min");
  assert.equal(ahead.detail, "117 s per unanswered question");
  assert.equal(ahead.cls, "good");

  app.run("S.exam.picks = Object.fromEntries(S.exam.queue.slice(0, 2).map(q => [q.id, [0]]))");
  const behind = app.json("examPace(S.exam, 600000)");
  assert.equal(behind.label, "−6 min");
  assert.equal(behind.detail, "100 s per unanswered question");
  assert.equal(behind.cls, "warn");

  app.run("S.exam.picks = Object.fromEntries(S.exam.queue.map(q => [q.id, [0]]))");
  const done = app.json("examPace(S.exam, 3600000)");
  assert.equal(done.label, "All answered");
  assert.equal(done.detail, "00:40:00 left");
  assert.equal(done.cls, "good");
  assert.equal(done.delta, 0);

  assert.equal(app.run("examPace(null, 0)"), null);
});

test("the pace badge renders in the question and grid views and updates in place", () => {
  const app = load();
  app.run("startExam(); S.exam.endsAt = 6000000; Date.now = () => 600000;");
  app.run("S.exam.picks = Object.fromEntries(S.exam.queue.slice(0, 10).map(q => [q.id, [0]]))");
  app.run("render()");

  const html = app.html();
  assert.match(html, /id="paceBadge"/);
  assert.match(html, /id="paceDetail"/);
  assert.match(html, /\+8 min/);
  assert.equal(app.run("document.querySelector('#paceBadge').className"), "badge good");
  assert.equal(app.run("document.querySelector('#paceDetail').textContent"), "117 s per unanswered question");

  app.run("S.exam.picks = Object.fromEntries(S.exam.queue.slice(0, 2).map(q => [q.id, [0]]))");
  app.run("paintClock()");
  assert.equal(app.run("document.querySelector('#paceBadge').textContent"), "−6 min");
  assert.equal(app.run("document.querySelector('#paceBadge').className"), "badge warn");
  assert.equal(app.run("document.querySelector('#paceDetail').textContent"), "100 s per unanswered question");

  app.run("S.exam.view = 'grid'; render()");
  assert.match(app.html(), /id="paceBadge"/);
});

/* ---------- notes review ---------- */

test("notes list keeps note-only records and sorts by the latest answer", () => {
  const app = load();
  assert.deepEqual(app.json("notesList()"), []);
  app.run(`saved.questions = {
    [QUESTIONS[0].id]: { attempts: 1, wrongs: 0, box: 0, due: 0, lastAnswered: 100, lastCorrect: true, lastGuessed: false, note: "older" },
    [QUESTIONS[1].id]: { attempts: 1, wrongs: 0, box: 0, due: 0, lastAnswered: 200, lastCorrect: true, lastGuessed: false, note: "newer" },
    [QUESTIONS[2].id]: { attempts: 0, wrongs: 0, box: 0, due: 0, lastAnswered: 0, lastCorrect: null, lastGuessed: false, note: "note only" }
  }`);
  const notes = app.json("notesList().map(x => x.rec.note)");
  assert.deepEqual(notes, ["newer", "older", "note only"]);
});

test("Progress lists recent notes, escapes them and caps the visible rows", () => {
  const app = load();
  assert.doesNotMatch(app.html(), /Your notes/);
  const ids = app.json("QUESTIONS.slice(0, 11).map(q => q.id)");
  const names = ["note-alpha", "note-bravo", "note-charlie", "note-delta", "note-echo", "note-foxtrot",
    "note-golf", "note-hotel", "note-india", "note-juliet", "note-<b>kappa</b>"];
  app.run(`saved.questions = Object.fromEntries(${JSON.stringify(ids)}.map((id, i) => [id, { attempts: 1, wrongs: 0, box: 0, due: 0, lastAnswered: i + 1, lastCorrect: true, lastGuessed: false, note: ${JSON.stringify(names)}[i] }]))`);

  const html = app.run("progressView()");
  assert.ok(html.indexOf("Blueprint coverage") < html.indexOf("Your notes"), "notes come after coverage");
  assert.ok(html.indexOf("Your notes") < html.indexOf("Hands-on labs"), "notes come before labs");
  assert.match(html, /Your notes/);
  assert.match(html, /11 notes/);
  assert.match(html, /Showing the 10 most recent of 11\./);
  assert.match(html, /Practise noted questions \(11\)/);
  assert.match(html, /data-act="notes-set"/);
  assert.match(html, /data-act="export-notes"/);
  assert.doesNotMatch(html, /note-alpha/, "the oldest note is outside the ten shown");
  assert.match(html, /note-juliet/);
  assert.match(html, /note-&lt;b&gt;kappa&lt;\/b&gt;/, "note text is escaped");
  assert.doesNotMatch(html, /note-<b>kappa/);
});

test("the notes button practises every noted question and announces it", async () => {
  const app = load();
  app.run("saveNote(QUESTIONS[0].id, 'first')");
  app.run("saveNote(QUESTIONS[3].id, 'second')");
  const ids = app.json("QUESTIONS.slice(0, 4).map(q => q.id)");
  const expected = [ids[0], ids[3]].sort();

  await app.click({ act: "notes-set" });
  assert.equal(app.run("S.mode"), "practice");
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)").sort(), expected);
  assert.equal(app.run("S.status"), "Notes set: 2 questions.");
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "Notes set: 2 questions.");

  const one = load();
  one.run("saveNote(QUESTIONS[0].id, 'only')");
  await one.click({ act: "notes-set" });
  assert.equal(one.run("S.status"), "Notes set: 1 question.");

  const empty = load();
  await empty.click({ act: "notes-set" });
  assert.equal(empty.run("S.mode"), "progress");
  assert.equal(empty.run("S.status"), "");
});

test("the notes button uses every note, and equal timestamps sort by id", async () => {
  const app = load();
  const ids = app.json("QUESTIONS.slice(0, 11).map(q => q.id)");
  app.run(`saved.questions = Object.fromEntries(${JSON.stringify(ids)}.map((id, i) => [id, { attempts: 1, wrongs: 0, box: 0, due: 0, lastAnswered: i + 1, lastCorrect: true, lastGuessed: false, note: 'note-' + i }]))`);

  await app.click({ act: "notes-set" });
  assert.equal(app.json("S.practice.queue.length"), 11, "the ten shown do not cap the practice set");
  assert.equal(app.run("S.status"), "Notes set: 11 questions.");

  const tie = load();
  const tieIds = tie.json("QUESTIONS.slice(3, 5).map(q => q.id)").sort();
  tie.run(`saved.questions = Object.fromEntries(${JSON.stringify(tieIds)}.map((id, i) => [id, { attempts: 1, wrongs: 0, box: 0, due: 0, lastAnswered: 300, lastCorrect: true, lastGuessed: false, note: 'tie-' + i }]))`);
  assert.deepEqual(tie.json("notesList().map(x => x.q.id)"), tieIds);
});

/* ---------- Cloudflare deployment ---------- */

test("the Cloudflare config serves site as assets and the worker sends / to /quiz", async () => {
  const cfg = JSON.parse(readFileSync(path.join(ROOT, "wrangler.json"), "utf8"));
  assert.equal(cfg.main, "engine/worker.mjs");
  assert.equal(cfg.assets.binding, "ASSETS");
  assert.equal(cfg.assets.html_handling, "auto-trailing-slash");
  assert.equal(path.resolve(ROOT, cfg.assets.directory), site);
  assert.equal(cfg.d1_databases[0].binding, "DB");
  assert.equal(cfg.d1_databases[0].database_name, "ai103-sync");
  assert.equal(cfg.ratelimits[0].name, "WRITE_LIMIT", "the worker's write limiter is bound");
  assert.match(readFileSync(path.join(ROOT, cfg.main), "utf8"), /export default/);
  assert.match(html, /connect-src 'self'/);

  const seen = [];
  const env = { ASSETS: { fetch: async req => { seen.push(req.url); return new Response("asset", { status: 200 }); } } };
  const redirect = await worker.fetch(new Request("https://study.example/?x=1"), env);
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get("location"), "https://study.example/quiz?x=1");

  const asset = await worker.fetch(new Request("https://study.example/quiz"), env);
  assert.equal(await asset.text(), "asset");
  assert.deepEqual(seen, ["https://study.example/quiz"]);
});

/* ---------- optional cloud sync: D1 API and client ---------- */

function fakeD1(){
  const rows = new Map();
  const history = [];
  const accounts = new Map();   // username -> { id, username, password_hash, code }
  const sessions = new Map();   // token hash -> { account_id, expires_at }
  const ownedCodes = () => new Set([...accounts.values()].map(a => a.code));
  let nextId = 1;
  return {
    rows,
    history,
    accounts,
    sessions,
    async batch(statements){
      const out = [];
      for (const statement of statements) out.push(await statement.run());
      return out;
    },
    prepare(sql){
      let args = [];
      return {
        bind(...a){ args = a; return this; },
        async first(){
          if (sql.includes("FROM sessions")){
            const [hash, now] = args;
            const s = sessions.get(hash);
            if (!s || s.expires_at <= now) return null;
            const a = [...accounts.values()].find(x => x.id === s.account_id);
            return a ? { id: a.id, username: a.username, password_hash: a.password_hash, code: a.code, expires_at: s.expires_at } : null;
          }
          if (sql.includes("FROM accounts")){
            const a = accounts.get(args[0]);
            return a ? { id: a.id, password_hash: a.password_hash } : null;
          }
          if (sql.includes("FROM progress_history")){
            const h = history.find(x => x.id === args[0] && x.code === args[1]);
            return h ? { payload: h.payload, updated_at: h.updatedAt } : null;
          }
          if (sql.includes("updated_at = ?")){
            const row = rows.get(args[0]);
            return row && row.updatedAt === args[1] ? { payload: row.payload, updated_at: row.updatedAt } : null;
          }
          const row = rows.get(args[0]);
          return row ? { payload: row.payload, updated_at: row.updatedAt } : null;
        },
        async all(){
          if (!sql.includes("FROM progress_history")) throw new Error("unexpected all");
          return {
            results: history.filter(h => h.code === args[0]).sort((a, b) => b.id - a.id).slice(0, 10)
              .map(h => ({ id: h.id, updated_at: h.updatedAt }))
          };
        },
        async run(){
          if (sql.includes("INTO accounts")){
            const [username, hash, code, at] = args;
            if (accounts.has(username)) throw new Error("unique");
            accounts.set(username, { id: nextId++, username, password_hash: hash, code, created_at: at });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE accounts")){
            const [hash, id] = args;
            for (const a of accounts.values()) if (a.id === id) a.password_hash = hash;
            return { meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE sessions")){
            const [expiresAt, hash] = args;
            const s = sessions.get(hash);
            if (s) s.expires_at = expiresAt;
            return { meta: { changes: s ? 1 : 0 } };
          }
          if (sql.includes("INTO sessions")){
            const [hash, accountId, expiresAt] = args;
            sessions.set(hash, { account_id: accountId, expires_at: expiresAt });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("DELETE FROM sessions")){
            if (sql.includes("account_id")){
              const [id, keep] = args;
              for (const [hash, s] of sessions) if (s.account_id === id && hash !== keep) sessions.delete(hash);
              return { meta: { changes: 1 } };
            }
            if (sql.includes("token_hash = ?")){
              sessions.delete(args[0]);
              return { meta: { changes: 1 } };
            }
            const [now] = args;
            for (const [hash, s] of sessions) if (s.expires_at <= now) sessions.delete(hash);
            return { meta: { changes: 1 } };
          }
          if (sql.includes("WHERE code IN")){
            const [cutoff, keep] = args;
            const owned = ownedCodes();
            for (let i = history.length - 1; i >= 0; i--){
              const row = rows.get(history[i].code);
              if (row && row.updatedAt < cutoff && history[i].code !== keep && !owned.has(history[i].code)) history.splice(i, 1);
            }
            return { meta: { changes: 0 } };
          }
          if (sql.startsWith("DELETE FROM progress WHERE")){
            const [cutoff, keep] = args;
            const owned = ownedCodes();
            for (const [c, row] of rows) if (row.updatedAt < cutoff && c !== keep && !owned.has(c)) rows.delete(c);
            return { meta: { changes: 0 } };
          }
          if (sql.includes("INSERT INTO progress_history")){
            if (sql.includes("SELECT")){
              const [code, base, force, , cutoff] = args;
              const row = rows.get(code);
              if (!row || row.updatedAt !== base) return { meta: { changes: 0 } };
              if (!force && history.some(h => h.code === code && h.updatedAt > cutoff)) return { meta: { changes: 0 } };
              history.push({ id: nextId++, code: args[0], payload: row.payload, updatedAt: row.updatedAt });
              return { meta: { changes: 1 } };
            }
            history.push({ id: nextId++, code: args[0], payload: args[1], updatedAt: args[2] });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("DELETE FROM progress_history") && sql.includes("id = ?")){
            const idx = history.findIndex(h => h.id === args[0] && h.code === args[1]);
            if (idx < 0) return { meta: { changes: 0 } };
            history.splice(idx, 1);
            return { meta: { changes: 1 } };
          }
          if (sql.includes("DELETE FROM progress_history")){
            const own = history.filter(h => h.code === args[0]).sort((a, b) => b.id - a.id);
            const keep = new Set(own.slice(0, 10).map(h => h.id));
            for (let i = history.length - 1; i >= 0; i--){
              if (history[i].code === args[0] && !keep.has(history[i].id)) history.splice(i, 1);
            }
            return { meta: { changes: 1 } };
          }
          if (sql.includes("INSERT OR IGNORE")){
            if (rows.has(args[0]) || rows.size >= args[3]) return { meta: { changes: 0 } };
            rows.set(args[0], { payload: args[1], updatedAt: args[2] });
            return { meta: { changes: 1 } };
          }
          if (sql.trim().startsWith("UPDATE")){
            const [payload, updatedAt, code, base] = args;
            const row = rows.get(code);
            if (!row || row.updatedAt !== base) return { meta: { changes: 0 } };
            rows.set(code, { payload, updatedAt });
            return { meta: { changes: 1 } };
          }
          throw new Error("unexpected run");
        }
      };
    }
  };
}

test("the D1 API stores and returns a progress record by bearer code", async () => {
  const db = fakeD1();
  const env = { DB: db, ASSETS: { fetch: async () => new Response("asset") } };
  const code = "AI103-ABCD-EFGH-JKLM-NPQR";
  const payload = { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {} };
  const url = "https://study.example/api/progress";

  const put = await worker.fetch(new Request(url, {
    method: "PUT",
    headers: { authorization: "Bearer " + code, "content-type": "application/json" },
    body: JSON.stringify(payload)
  }), env);
  assert.equal(put.status, 200);
  const putBody = await put.json();
  assert.equal(typeof putBody.updatedAt, "number");

  const firstHistory = await worker.fetch(new Request(url + "/history", { headers: { authorization: "Bearer " + code } }), env);
  assert.equal((await firstHistory.json()).versions.length, 0, "the first insert has no prior version");

  const get = await worker.fetch(new Request(url, { headers: { authorization: "Bearer " + code } }), env);
  assert.equal(get.status, 200);
  assert.deepEqual((await get.json()).payload, payload);

  const stale = await worker.fetch(new Request(url, {
    method: "PUT",
    headers: { authorization: "Bearer " + code, "content-type": "application/json" },
    body: JSON.stringify(payload)
  }), env);
  assert.equal(stale.status, 409, "a second base-0 write cannot overwrite");
  assert.equal((await stale.json()).error, "conflict");

  const fresh = await worker.fetch(new Request(url, {
    method: "PUT",
    headers: {
      authorization: "Bearer " + code,
      "content-type": "application/json",
      "x-base-updated-at": String(putBody.updatedAt)
    },
    body: JSON.stringify({ ...payload, plan: { examDate: "2026-12-01" } })
  }), env);
  assert.equal(fresh.status, 200, "the current base updates the record");

  const list = await worker.fetch(new Request(url + "/history", { headers: { authorization: "Bearer " + code } }), env);
  assert.equal(list.status, 200);
  const versions = (await list.json()).versions;
  assert.equal(versions.length, 1, "the replaced copy is archived");
  assert.equal(versions[0].updatedAt, putBody.updatedAt, "the archived version keeps its timestamp");

  const version = await worker.fetch(new Request(url + "/history/" + versions[0].id, { headers: { authorization: "Bearer " + code } }), env);
  assert.equal(version.status, 200);
  assert.deepEqual((await version.json()).payload, payload, "the archive keeps the replaced payload");

  const foreign = await worker.fetch(new Request(url + "/history/" + versions[0].id, { headers: { authorization: "Bearer AI103-ZZZZ-ZZZZ-ZZZZ-ZZZZ" } }), env);
  assert.equal(foreign.status, 404, "versions are scoped to their sync code");

  const foreignDelete = await worker.fetch(new Request(url + "/history/" + versions[0].id, { method: "DELETE", headers: { authorization: "Bearer AI103-ZZZZ-ZZZZ-ZZZZ-ZZZZ" } }), env);
  assert.equal(foreignDelete.status, 404, "another code cannot delete it");

  const del = await worker.fetch(new Request(url + "/history/" + versions[0].id, { method: "DELETE", headers: { authorization: "Bearer " + code } }), env);
  assert.equal(del.status, 200);
  assert.deepEqual(await del.json(), { deleted: true });
  const gone = await worker.fetch(new Request(url + "/history/" + versions[0].id, { headers: { authorization: "Bearer " + code } }), env);
  assert.equal(gone.status, 404, "the deleted version is gone");

  const missing = await worker.fetch(new Request(url, { headers: { authorization: "Bearer AI103-ZZZZ-ZZZZ-ZZZZ-ZZZZ" } }), env);
  assert.equal(missing.status, 404);
});

test("the D1 API rejects malformed codes, payloads, and oversized bodies", async () => {
  const env = { DB: fakeD1(), ASSETS: { fetch: async () => new Response("asset") } };
  const url = "https://study.example/api/progress";
  const auth = { authorization: "Bearer AI103-ABCD-EFGH-JKLM-NPQR" };

  assert.equal((await worker.fetch(new Request(url), env)).status, 400, "no code");
  assert.equal((await worker.fetch(new Request(url, { headers: { authorization: "Bearer nope" } }), env)).status, 400, "bad code");
  assert.equal((await worker.fetch(new Request(url, { headers: { authorization: "AI103-ABCD-EFGH-JKLM-NPQR" } }), env)).status, 400, "Bearer is required");
  assert.equal((await worker.fetch(new Request(url, { method: "PUT", headers: { ...auth, "x-base-updated-at": "-1" }, body: "{}" }), env)).status, 400, "bad base");
  assert.equal((await worker.fetch(new Request(url, { method: "PUT", headers: auth, body: "{" }), env)).status, 400, "bad JSON");
  assert.equal((await worker.fetch(new Request(url, { method: "PUT", headers: auth, body: JSON.stringify({ v: 1 }) }), env)).status, 400, "bad shape");
  assert.equal((await worker.fetch(new Request(url, { method: "PUT", headers: auth, body: "x".repeat(641 * 1024) }), env)).status, 413, "oversized");
  assert.equal((await worker.fetch(new Request(url, { method: "DELETE", headers: auth }), env)).status, 405, "wrong method");
  assert.equal((await worker.fetch(new Request(url, { headers: auth }), { ASSETS: env.ASSETS })).status, 503, "no binding");
  assert.deepEqual(await (await worker.fetch(new Request("https://study.example/api/health"), env)).json(), { ok: true, database: true });
});

test("cloud sync uploads with CAS and a pull replaces idempotently", async () => {
  const calls = [];
  let remote = null;
  const fetchStub = async (url, init = {}) => {
    const method = init.method || "GET";
    const headers = init.headers || {};
    calls.push({ method, auth: headers.authorization, base: headers["x-base-updated-at"], body: init.body });
    if (method === "PUT"){
      remote = { payload: JSON.parse(init.body), updatedAt: 1700000000000 };
      return new Response(JSON.stringify({ updatedAt: remote.updatedAt }), { status: 200 });
    }
    if (!remote) return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
    return new Response(JSON.stringify(remote), { status: 200 });
  };

  const a = load({}, { fetch: fetchStub });
  const code = a.run("makeSyncCode()");
  assert.match(code, /^AI103(-[A-Z0-9]{4}){4}$/);
  assert.equal(new Set(Array.from({ length: 10 }, () => a.run("makeSyncCode()"))).size, 10, "codes are random");
  a.run(`cloud.code = ${JSON.stringify(code)}; saveCloud()`);

  const qid = a.json("QUESTIONS[0].id");
  a.run(`recordAnswer(${JSON.stringify(qid)}, QUESTIONS[0].answer, true)`);
  assert.equal(await a.run("cloudUpload()"), true);
  const put = calls.filter(c => c.method === "PUT").pop();
  assert.equal(put.auth, "Bearer " + code);
  assert.equal(put.base, "0");
  assert.equal(JSON.parse(put.body).questions[qid].attempts, 1);

  const b = load({ "ai103.sync.v1": JSON.stringify({ code, lastAt: 0 }) }, { fetch: fetchStub });
  const other = b.json("QUESTIONS[1].id");
  b.run(`recordAnswer(${JSON.stringify(other)}, QUESTIONS[1].answer, true)`);
  assert.equal(await b.run("cloudDownload()"), true);
  assert.deepEqual(b.json("Object.keys(saved.questions)"), [qid], "pull replaces local progress");
  assert.match(b.run("S.status"), /Replaced local progress/);

  assert.equal(await b.run("cloudDownload()"), true);
  assert.equal(b.json(`saved.questions[${JSON.stringify(qid)}].attempts`), 1, "a second pull does not duplicate history");
  assert.equal(b.run("cloud.lastAt"), 1700000000000);
});

test("a pull that resolves after a code change is discarded", async () => {
  const codeA = "AI103-AAAA-AAAA-AAAA-AAAA";
  const codeB = "AI103-BBBB-BBBB-BBBB-BBBB";
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const app = load({}, { fetch: async () => gate });
  app.run(`cloud.code = ${JSON.stringify(codeA)}; saveCloud()`);

  const qid = app.json("QUESTIONS[0].id");
  const before = app.json("saved.questions");
  const pull = app.run("cloudDownload()");
  app.run(`cloudUseCode(${JSON.stringify(codeB)})`);
  const remote = {
    v: 1,
    questions: {
      [qid]: { box: 0, due: 1, attempts: 9, wrongs: 9, lastPicked: [], lastAnswered: 1, lastCorrect: false, lastGuessed: false, note: "" }
    },
    cases: {}, cards: {}, exams: [], plan: {}, labs: {}
  };
  release(new Response(JSON.stringify({ payload: remote, updatedAt: 5 }), { status: 200 }));

  assert.equal(await pull, false, "the old response is ignored");
  assert.deepEqual(app.json("saved.questions"), before);
  assert.equal(app.run("cloud.code"), codeB);
});

test("a pull is discarded if local progress changes while it loads", async () => {  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const app = load({}, { fetch: async () => gate });
  app.run("cloud.code = 'AI103-DDDD-DDDD-DDDD-DDDD'; saveCloud()");

  const qid = app.json("QUESTIONS[0].id");
  const pull = app.run("cloudDownload()");
  app.run(`recordAnswer(${JSON.stringify(qid)}, QUESTIONS[0].answer, true)`);

  const remoteQ = app.json("QUESTIONS[1].id");
  const remote = {
    v: 1,
    questions: {
      [remoteQ]: { box: 0, due: 1, attempts: 9, wrongs: 9, lastPicked: [], lastAnswered: 1, lastCorrect: false, lastGuessed: false, note: "" }
    },
    cases: {}, cards: {}, exams: [], plan: {}, labs: {}
  };
  release(new Response(JSON.stringify({ payload: remote, updatedAt: 9 }), { status: 200 }));

  assert.equal(await pull, false, "the cloud copy does not overwrite newer local work");
  assert.ok(app.json("Object.keys(saved.questions)").includes(qid));
  assert.ok(!app.json("Object.keys(saved.questions)").includes(remoteQ));
  assert.match(app.run("S.status"), /Progress changed while/);
});

test("the pull guard also covers in-memory work that could not be saved", async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const app = load({}, { fetch: async () => gate, failProgressWrite: true });
  app.run("cloud.code = 'AI103-EEEE-EEEE-EEEE-EEEE'; saveCloud()");

  const qid = app.json("QUESTIONS[0].id");
  const pull = app.run("cloudDownload()");
  app.run(`recordAnswer(${JSON.stringify(qid)}, QUESTIONS[0].answer, true)`);
  release(new Response(JSON.stringify({
    payload: { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {} },
    updatedAt: 9
  }), { status: 200 }));

  assert.equal(await pull, false);
  assert.ok(app.json("Object.keys(saved.questions)").includes(qid), "in-memory work survives");
  assert.equal(app.run("storageOk"), false, "the write really did fail");
});

test("a sync code change in another tab is adopted and can be forgotten", () => {
  const app = load();
  app.winFire("storage", {
    key: "ai103.sync.v1",
    newValue: JSON.stringify({ code: "AI103-CCCC-CCCC-CCCC-CCCC", lastAt: 42 })
  });
  assert.equal(app.run("cloud.code"), "AI103-CCCC-CCCC-CCCC-CCCC");
  assert.equal(app.run("cloud.lastAt"), 42);

  app.winFire("storage", { key: "ai103.sync.v1", newValue: null });
  assert.equal(app.run("cloud.code"), "");
});

test("the cloud panel is opt-in, shows the code, and rejects a bad code", () => {
  const app = load();
  const off = app.run("cloudPanel()");
  assert.match(off, /Create sync code/);
  assert.match(off, /anyone who has it can read or replace/i);
  assert.match(app.html(), /Cloud sync/);

  app.run("cloud.code = 'AI103-ABCD-EFGH-JKLM-NPQR'; saveCloud()");
  const on = app.run("cloudPanel()");
  assert.match(on, /AI103-ABCD-EFGH-JKLM-NPQR/);
  assert.match(on, /Pull &amp; replace/);
  assert.equal(app.run("cloudUseCode('bad')"), false);
  assert.match(app.run("S.status"), /not a valid sync code/);
  assert.equal(app.run("cloudUseCode('ai103-abcd-efgh-jklm-npqr')"), true);
  assert.equal(app.run("cloud.code"), "AI103-ABCD-EFGH-JKLM-NPQR");
});

test("cloud backups can be listed and restored through the API", async () => {  const calls = [];
  const original = { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {} };
  const fetchStub = async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ url, method, body: init.body });
    if (url.endsWith("/api/progress/history")){
      return new Response(JSON.stringify({ versions: [{ id: 7, updatedAt: 123 }] }), { status: 200 });
    }
    if (url.endsWith("/api/progress/history/7")){
      if ((init.method || "GET") === "DELETE"){
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ payload: original, updatedAt: 100 }), { status: 200 });
    }
    if (method === "PUT"){
      return new Response(JSON.stringify({ updatedAt: 456 }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
  };

  const app = load({}, { fetch: fetchStub });
  app.run("cloud.code = 'AI103-FFFF-FFFF-FFFF-FFFF'; saveCloud()");

  assert.equal(await app.run("cloudHistory()"), true);
  assert.deepEqual(app.json("cloud.versions"), [{ id: 7, updatedAt: 123 }]);
  assert.match(app.run("cloudPanel()"), /Restore/);

  assert.equal(await app.run("cloudRestoreNow('AI103-FFFF-FFFF-FFFF-FFFF', cloudGen, 7, progressRev)"), true);
  assert.match(app.run("S.status"), /Restored the cloud backup/);
  assert.deepEqual(app.json("saved.plan"), {});
  assert.equal(calls.some(c => c.method === "PUT"), true, "the restored copy is uploaded before it is adopted");

  app.run("cloud.versions = [{ id: 7, updatedAt: 123 }, { id: 8, updatedAt: 124 }]");
  assert.equal(await app.run("cloudDeleteNow('AI103-FFFF-FFFF-FFFF-FFFF', cloudGen, 7)"), true);
  assert.deepEqual(app.json("cloud.versions"), [{ id: 8, updatedAt: 124 }]);
  assert.match(app.run("S.status"), /Cloud backup deleted/);
  assert.equal(calls.some(c => c.method === "DELETE" && c.url.endsWith("/history/7")), true, "a real DELETE is sent");
});

test("deleting one backup leaves the current progress and the other backup", async () => {
  const db = fakeD1();
  const env = { DB: db, ASSETS: { fetch: async () => new Response("asset") } };
  const code = "AI103-DELT-DELT-DELT-DELT";
  const url = "https://study.example/api/progress";
  let base = 0;

  for (let i = 0; i < 3; i++){
    const body = JSON.stringify({ v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: { i }, labs: {} });
    const res = await worker.fetch(new Request(url, {
      method: "PUT",
      headers: { authorization: "Bearer " + code, "content-type": "application/json", "x-base-updated-at": String(base), "x-backup": "1" },
      body
    }), env);
    assert.equal(res.status, 200);
    base = (await res.json()).updatedAt;
    await new Promise(resolve => setTimeout(resolve, 2));
  }

  const before = (await (await worker.fetch(new Request(url + "/history", { headers: { authorization: "Bearer " + code } }), env)).json()).versions;
  assert.equal(before.length, 2, "two replacements, two backups");

  const del = await worker.fetch(new Request(url + "/history/" + before[0].id, { method: "DELETE", headers: { authorization: "Bearer " + code } }), env);
  assert.equal(del.status, 200);

  const after = (await (await worker.fetch(new Request(url + "/history", { headers: { authorization: "Bearer " + code } }), env)).json()).versions;
  assert.equal(after.length, 1, "only the selected backup is removed");
  assert.equal(after[0].id, before[1].id, "the other backup survives");

  const current = await (await worker.fetch(new Request(url, { headers: { authorization: "Bearer " + code } }), env)).json();
  assert.deepEqual(current.payload.plan, { i: 2 }, "the current progress row is untouched");

  const old = await worker.fetch(new Request(url + "/history/" + before[1].id, { headers: { authorization: "Bearer " + code } }), env);
  assert.deepEqual((await old.json()).payload.plan, { i: 0 }, "the surviving backup is still readable");
});

test("the largest realistic progress record fits the upload limit", async () => {
  const app = load();
  // A full 500-character note on every question, half of it quotes and newlines, the characters JSON escaping doubles.
  const note = 'a"b\n'.repeat(125);
  const payload = app.json(`(() => {
    const now = Date.now(), note = ${JSON.stringify(note)};
    const p = { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: { examDate: '2026-12-01' }, labs: {} };
    for (const q of QUESTIONS) p.questions[q.id] = { box: 4, due: now, attempts: 99999, wrongs: 99999, lastPicked: [0, 1, 2, 3, 4, 5], lastAnswered: now, lastCorrect: false, lastGuessed: true, note };
    for (const id of CARD_IDS) p.cards[id] = { box: 4, due: now, attempts: 99999, wrongs: 99999, lastAnswered: now };
    for (const c of CASES) p.cases[c.id] = { best: 99, last: 99, attempts: 9999 };
    const domains = Object.fromEntries(DOMAINS.map(d => [d.id, [99, 99]]));
    const missed = QUESTIONS.slice(0, EXAM_SIZE).map(q => q.id);
    for (let i = 0; i < EXAM_HISTORY_CAP; i++) p.exams.push({ at: now + i, correct: 0, total: EXAM_SIZE, answered: EXAM_SIZE, domains, missed, expiredAway: true });
    for (const lab of DATA.labs) p.labs[lab.id] = '2026-11-05';
    return sanitizeProgress(p);
  })()`);
  const body = JSON.stringify(payload);
  assert.equal(Object.keys(payload.questions).length, app.run("QUESTIONS.length"), "every question carries a note");
  const env = { DB: fakeD1(), ASSETS: { fetch: async () => new Response("asset") } };
  const res = await worker.fetch(new Request("https://study.example/api/progress", {
    method: "PUT",
    headers: { authorization: "Bearer AI103-SIZE-SIZE-SIZE-SIZE", "content-type": "application/json" },
    body
  }), env);
  assert.equal(res.status, 200, "a full study record is accepted (" + body.length + " chars)");
});

test("autosaves archive at most hourly, but Keep and Restore always archive", async () => {
  const db = fakeD1();
  const env = { DB: db, ASSETS: { fetch: async () => new Response("asset") } };
  const code = "AI103-HOUR-HOUR-HOUR-HOUR";
  const url = "https://study.example/api/progress";
  let base = 0;
  const put = async (i, extra = {}) => {
    const res = await worker.fetch(new Request(url, {
      method: "PUT",
      headers: { authorization: "Bearer " + code, "x-base-updated-at": String(base), ...extra },
      body: JSON.stringify({ v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: { i }, labs: {} })
    }), env);
    assert.equal(res.status, 200);
    base = (await res.json()).updatedAt;
    await new Promise(resolve => setTimeout(resolve, 2));
  };
  for (let i = 0; i < 15; i++) await put(i);
  assert.equal(db.history.length, 1, "a burst of autosaves leaves one backup, not ten");
  await put(15, { "x-backup": "1" });
  assert.equal(db.history.length, 2, "a forced write archives the copy it replaces");
  assert.deepEqual(JSON.parse(db.history.at(-1).payload).plan, { i: 14 });
});

test("first uploads stop at the code cap with 507, existing codes keep working", async () => {
  const db = fakeD1();
  const env = { DB: db, ASSETS: { fetch: async () => new Response("asset") } };
  const url = "https://study.example/api/progress";
  const body = JSON.stringify({ v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {} });
  const now = Date.now();
  for (let i = 0; i < 60; i++) db.rows.set("AI103-FULL-FULL-FULL-" + String(i).padStart(4, "0"), { payload: body, updatedAt: now });

  const fresh = await worker.fetch(new Request(url, { method: "PUT", headers: { authorization: "Bearer AI103-NEWW-NEWW-NEWW-NEWW" }, body }), env);
  assert.equal(fresh.status, 507);
  assert.equal((await fresh.json()).error, "storage_full");
  assert.equal(db.rows.size, 60);

  const existing = await worker.fetch(new Request(url, {
    method: "PUT",
    headers: { authorization: "Bearer AI103-FULL-FULL-FULL-0000", "x-base-updated-at": String(now) },
    body
  }), env);
  assert.equal(existing.status, 200, "codes already stored still update");

  const stale = await worker.fetch(new Request(url, { method: "PUT", headers: { authorization: "Bearer AI103-FULL-FULL-FULL-0001" }, body }), env);
  assert.equal(stale.status, 409, "a base-0 write to an existing code is still a conflict");
});

test("a new code reclaims slots from codes idle for 90 days, never its own", async () => {
  const db = fakeD1();
  const env = { DB: db, ASSETS: { fetch: async () => new Response("asset") } };
  const url = "https://study.example/api/progress";
  const body = JSON.stringify({ v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {} });
  const old = Date.now() - 91 * 24 * 60 * 60 * 1000;
  for (let i = 0; i < 60; i++) db.rows.set("AI103-FULL-FULL-FULL-" + String(i).padStart(4, "0"), { payload: body, updatedAt: i < 2 ? old : Date.now() });
  db.history.push({ id: 1, code: "AI103-FULL-FULL-FULL-0000", payload: body, updatedAt: old });

  const own = await worker.fetch(new Request(url, { method: "PUT", headers: { authorization: "Bearer AI103-FULL-FULL-FULL-0001" }, body }), env);
  assert.equal(own.status, 409, "an idle code's own base-0 write still conflicts instead of replacing it");
  assert.ok(db.rows.has("AI103-FULL-FULL-FULL-0001"));

  const fresh = await worker.fetch(new Request(url, { method: "PUT", headers: { authorization: "Bearer AI103-NEWW-NEWW-NEWW-NEWW" }, body }), env);
  assert.equal(fresh.status, 200, "the idle slots make room");
  assert.ok(!db.rows.has("AI103-FULL-FULL-FULL-0000") && !db.rows.has("AI103-FULL-FULL-FULL-0001"));
  assert.equal(db.history.length, 0, "their backups go with them");
  assert.ok(db.rows.has("AI103-FULL-FULL-FULL-0059"), "active codes stay");
});

test("writes over the per-IP limit get 429 and touch nothing", async () => {
  const db = fakeD1();
  const keys = [];
  const env = {
    DB: db,
    ASSETS: { fetch: async () => new Response("asset") },
    WRITE_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success: false }; } }
  };
  const url = "https://study.example/api/progress";
  const headers = { authorization: "Bearer AI103-RATE-RATE-RATE-RATE", "cf-connecting-ip": "203.0.113.9" };
  const body = JSON.stringify({ v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {} });

  const put = await worker.fetch(new Request(url, { method: "PUT", headers, body }), env);
  assert.equal(put.status, 429);
  assert.equal((await put.json()).error, "rate_limited");
  assert.equal(db.rows.size, 0, "nothing is written");

  const del = await worker.fetch(new Request(url + "/history/1", { method: "DELETE", headers }), env);
  assert.equal(del.status, 429, "deletes are limited too");
  assert.deepEqual(keys, ["203.0.113.9", "203.0.113.9"], "the limit is keyed by client IP");

  const get = await worker.fetch(new Request(url, { headers }), env);
  assert.equal(get.status, 404, "reads are not limited");
});

/* ---------- accounts: registration, sessions and the account's own progress ---------- */

const AUTH_ENV = () => ({
  DB: fakeD1(),
  ASSETS: { fetch: async () => new Response("asset") },
  REGISTRATION_SECRET: "open sesame"
});
const authPost = (env, action, body, extra = {}) => worker.fetch(new Request("https://study.example/api/auth/" + action, {
  method: "POST",
  headers: { "content-type": "application/json", ...extra },
  body: JSON.stringify(body)
}), env);
const cookieOf = res => (res.headers.get("set-cookie") || "").split(";")[0];
const me = (env, cookie) => worker.fetch(new Request("https://study.example/api/auth/me", { headers: { cookie } }), env);
const progressWith = (env, cookie) => worker.fetch(new Request("https://study.example/api/progress", { headers: { cookie } }), env);
const ACCOUNT_PAYLOAD = { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: { day: 1 }, labs: {} };

test("registering signs the device in and its progress lives under the account's code", async () => {
  const env = AUTH_ENV();
  const res = await authPost(env, "register", { username: "Ana", password: "correct horse", secret: "open sesame" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { username: "ana" }, "the name is stored lowercased");
  assert.match(res.headers.get("set-cookie"), /HttpOnly/);
  assert.match(res.headers.get("set-cookie"), /Secure/, "https marks the cookie Secure");
  const cookie = cookieOf(res);

  const dev = await worker.fetch(new Request("http://localhost:8787/api/auth/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "ana", password: "correct horse" })
  }), env);
  assert.doesNotMatch(dev.headers.get("set-cookie"), /Secure/, "http keeps the cookie usable under wrangler dev");

  assert.deepEqual(await (await me(env, cookie)).json(), { username: "ana" });

  const put = await worker.fetch(new Request("https://study.example/api/progress", {
    method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(ACCOUNT_PAYLOAD)
  }), env);
  assert.equal(put.status, 200, "a session cookie alone is an identity");
  assert.ok(env.DB.rows.has(env.DB.accounts.get("ana").code), "stored under the account's own code");
  const who = await (await me(env, cookie)).json();
  assert.deepEqual(Object.keys(who), ["username"], "the account's code never reaches the client");
  assert.deepEqual((await (await progressWith(env, cookie)).json()).payload.plan, { day: 1 });
});

test("registration needs the setup secret, a sane name and password, and a worker that has a secret", async () => {
  const env = AUTH_ENV();
  const secret = await authPost(env, "register", { username: "ana", password: "correct horse", secret: "nope" });
  assert.equal(secret.status, 403);
  assert.equal((await secret.json()).error, "bad_secret");
  assert.equal(env.DB.accounts.size, 0, "a bad secret creates nothing");

  const shut = await authPost({ ...AUTH_ENV(), REGISTRATION_SECRET: "" }, "register", { username: "ana", password: "correct horse", secret: "" });
  assert.equal(shut.status, 403);
  assert.equal((await shut.json()).error, "registration_closed", "no configured secret fails closed");

  assert.equal((await authPost(env, "register", { username: "a", password: "correct horse", secret: "open sesame" })).status, 400);
  assert.equal((await authPost(env, "register", { username: "ana", password: "short", secret: "open sesame" })).status, 400);

  assert.equal((await authPost(env, "register", { username: "ana", password: "correct horse", secret: "open sesame" })).status, 200);
  const again = await authPost(env, "register", { username: "ANA", password: "another phrase", secret: "open sesame" });
  assert.equal(again.status, 409);
  assert.equal((await again.json()).error, "username_taken", "names collide regardless of case");
});

test("a wrong password and an unknown user answer the same, and sign-in attempts are limited", async () => {
  const env = AUTH_ENV();
  await authPost(env, "register", { username: "ana", password: "correct horse", secret: "open sesame" });

  const wrong = await authPost(env, "login", { username: "ana", password: "wrong horse" });
  const unknown = await authPost(env, "login", { username: "nobody", password: "wrong horse" });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(await wrong.json(), await unknown.json(), "the body does not reveal which names exist");

  const ok = await authPost(env, "login", { username: "ANA", password: "correct horse" });
  assert.equal(ok.status, 200);
  assert.match(cookieOf(ok), /^ai103_session=[a-f0-9]{64}$/, "32 random bytes, hex");

  const keys = [];
  const limited = { ...env, WRITE_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success: false }; } } };
  const res = await authPost(limited, "login", { username: "ana", password: "correct horse" }, { "cf-connecting-ip": "203.0.113.9" });
  assert.equal(res.status, 429);
  assert.deepEqual(keys, ["auth:203.0.113.9"], "sign-in has its own limiter key");
});

test("an expired session fails closed and a sign-out ends only that device", async () => {
  const env = AUTH_ENV();
  const first = await authPost(env, "register", { username: "ana", password: "correct horse", secret: "open sesame" });
  const second = await authPost(env, "login", { username: "ana", password: "correct horse" });
  const a = cookieOf(first), b = cookieOf(second);
  assert.equal((await me(env, b)).status, 200, "two devices hold two sessions");

  const out = await worker.fetch(new Request("https://study.example/api/auth/logout", { method: "POST", headers: { cookie: b } }), env);
  assert.equal(out.status, 200);
  assert.match(out.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal((await me(env, b)).status, 401, "the signed-out device is out");
  assert.equal((await me(env, a)).status, 200, "the other device is still in");

  for (const s of env.DB.sessions.values()) s.expires_at = Date.now() - 1;
  assert.equal((await me(env, a)).status, 401, "an expired session is refused");
  assert.equal((await progressWith(env, a)).status, 400, "and sync stops with it");
});

test("a session past halfway is extended on the next check, a fresh one is left alone", async () => {
  const env = AUTH_ENV();
  const cookie = cookieOf(await authPost(env, "register", { username: "ana", password: "correct horse", secret: "open sesame" }));
  const [hash] = [...env.DB.sessions.keys()];
  const soon = Date.now() + 1000;
  env.DB.sessions.get(hash).expires_at = soon;

  const res = await me(env, cookie);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("set-cookie") || "", /Max-Age=15552000/, "the cookie is reissued for another 180 days");
  assert.ok(env.DB.sessions.get(hash).expires_at > soon, "the stored expiry moved with it");

  const fresh = await me(env, cookie);
  assert.equal(fresh.status, 200);
  assert.equal(fresh.headers.get("set-cookie"), null, "a session past halfway costs no second write");
});

test("changing the password re-hashes it and signs the other devices out", async () => {
  const env = AUTH_ENV();
  const first = await authPost(env, "register", { username: "ana", password: "correct horse", secret: "open sesame" });
  const second = await authPost(env, "login", { username: "ana", password: "correct horse" });
  const a = cookieOf(first), b = cookieOf(second);
  const before = env.DB.accounts.get("ana").password_hash;
  assert.match(before, /^pbkdf2\$sha256\$100000\$/, "the stored form names the algorithm and cost");

  const wrong = await authPost(env, "password", { current: "nope", next: "brand new phrase" }, { cookie: a });
  assert.equal(wrong.status, 401);

  const ok = await authPost(env, "password", { current: "correct horse", next: "brand new phrase" }, { cookie: a });
  assert.equal(ok.status, 200);
  assert.notEqual(env.DB.accounts.get("ana").password_hash, before, "the hash changed");
  assert.equal((await authPost(env, "login", { username: "ana", password: "correct horse" })).status, 401, "the old password is gone");
  assert.equal((await authPost(env, "login", { username: "ana", password: "brand new phrase" })).status, 200);
  assert.equal((await me(env, b)).status, 401, "the other device must sign in again");
  assert.equal((await me(env, a)).status, 200, "the device that changed it stays");
});

test("an account's cloud copy survives the 90-day sweep that clears idle codes", async () => {
  const env = AUTH_ENV();
  const cookie = cookieOf(await authPost(env, "register", { username: "ana", password: "correct horse", secret: "open sesame" }));
  const body = JSON.stringify(ACCOUNT_PAYLOAD);
  await worker.fetch(new Request("https://study.example/api/progress", {
    method: "PUT", headers: { cookie, "content-type": "application/json" }, body
  }), env);

  const code = env.DB.accounts.get("ana").code;
  const old = Date.now() - 100 * 24 * 60 * 60 * 1000;
  env.DB.rows.get(code).updatedAt = old;   // the account was idle for a hundred days
  for (let i = 0; i < 59; i++){
    env.DB.rows.set("AI103-IDLE-IDLE-IDLE-" + String(i).padStart(4, "0"), { payload: body, updatedAt: old });
  }

  const fresh = await worker.fetch(new Request("https://study.example/api/progress", {
    method: "PUT", headers: { authorization: "Bearer AI103-NEWW-NEWW-NEWW-NEWW", "content-type": "application/json" }, body
  }), env);
  assert.equal(fresh.status, 200, "the idle slots make room for a new code");
  assert.ok(env.DB.rows.has(code), "the account's copy is not reclaimable");
  assert.equal([...env.DB.rows.keys()].filter(k => k.startsWith("AI103-IDLE-")).length, 0, "plain idle codes are gone");
});

test("signing in switches the device to the account and sends no sync code", async () => {
  const calls = [];
  const fetchStub = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", headers: init.headers || {} });
    if (url.endsWith("/api/auth/login")) return new Response(JSON.stringify({ username: "ana" }), { status: 200 });
    if (url.endsWith("/api/progress")) return new Response(JSON.stringify({ updatedAt: 900 }), { status: 200 });
    return new Response("{}", { status: 200 });
  };
  const app = load({}, { fetch: fetchStub });
  app.el("#authUser").value = "ana";
  app.el("#authPass").value = "correct horse";
  await app.run("authLogin()");

  assert.equal(app.run("cloud.account"), "ana");
  assert.equal(app.run("cloud.lastAt"), 900, "the upload returns the account's timestamp");
  assert.match(app.html(), /Signed in as/);
  const put = calls.find(c => c.method === "PUT");
  assert.equal(put.headers.authorization, undefined, "no sync code leaves the browser");
  assert.equal(JSON.parse(app.store.get("ai103.sync.v1")).account, "ana", "the account survives a reload");
});

test("signing in with an existing cloud copy offers Keep or Pull instead of replacing it", async () => {
  const fetchStub = async (url, init = {}) => {
    if (url.endsWith("/api/auth/login")) return new Response(JSON.stringify({ username: "ana" }), { status: 200 });
    return new Response(JSON.stringify({ error: "conflict", updatedAt: 500 }), { status: 409 });
  };
  const app = load({}, { fetch: fetchStub });
  app.el("#authUser").value = "ana";
  app.el("#authPass").value = "correct horse";
  await app.run("authLogin()");

  assert.equal(app.run("cloud.state"), "conflict");
  assert.match(app.run("S.status"), /Keep this device or Pull & replace/);
  assert.match(app.html(), /data-act="cloud-keep"/, "the choice is on screen");
  assert.equal(await app.run("cloudUpload({ silent: true })"), false, "nothing is replaced until the choice is made");
});

test("a failed sign-in keeps the username and says why", async () => {
  const app = load({}, { fetch: async () => new Response(JSON.stringify({ error: "bad_credentials" }), { status: 401 }) });
  app.el("#authUser").value = "ana";
  app.el("#authPass").value = "nope";
  await app.run("authLogin()");

  assert.equal(app.run("S.status"), "Wrong username or password.");
  assert.equal(app.run("authUser"), "ana");
  assert.match(app.run("cloudPanel()"), /value="ana"/, "the name survives the re-render");
  assert.equal(app.run("cloud.account"), "");
});

test("signing out stops syncing and leaves local progress alone", async () => {
  const app = load({ "ai103.sync.v1": JSON.stringify({ account: "ana", lastAt: 900 }) }, { fetch: async () => new Response("{}", { status: 200 }) });
  const before = app.run("JSON.stringify(saved)");
  await app.run("authSignOut()");

  assert.equal(app.run("cloud.account"), "");
  assert.equal(app.run("cloud.lastAt"), 0);
  assert.equal(app.run("cloudOn()"), false, "nothing queues an upload any more");
  assert.equal(app.run("cloudLabel()"), "Cloud sync off");
  assert.equal(app.run("JSON.stringify(saved)"), before, "progress is untouched");
  assert.match(app.html(), /data-act="auth-login"/, "the sign-in form is back");
});

test("the top bar carries the account, and its button opens the panel it lives in", async () => {
  const app = load();
  const button = app.el("#accountBtn");
  assert.equal(button.textContent, "Sign in", "a signed-out device offers sign-in from the top bar");

  await button.click();
  assert.equal(app.run("$('#cloudStatus').closest('details').open"), true, "the cloud panel opens");
  assert.equal(app.run("$('#authUser').focused"), true, "the username field takes focus");
});

test("a signed-in device shows its username in the top bar", () => {
  const app = load({ "ai103.sync.v1": JSON.stringify({ account: "ana", lastAt: 900 }) });
  assert.equal(app.el("#accountBtn").textContent, "ana");
});

test("creating an account uses the username typed inside the create form", async () => {
  const bodies = [];
  const fetchStub = async (url, init = {}) => {
    if (url.endsWith("/api/auth/register")){
      bodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ username: "bea" }), { status: 200 });
    }
    if (url.endsWith("/api/progress")) return new Response(JSON.stringify({ updatedAt: 700 }), { status: 200 });
    return new Response("{}", { status: 200 });
  };
  const app = load({}, { fetch: fetchStub });
  app.el("#authUser").value = "not-this-one";   // the sign-in field above the disclosure must be ignored
  app.el("#authNewUser").value = "bea";
  app.el("#authNewPass").value = "a throwaway phrase";
  app.el("#authSecret").value = "open sesame";
  await app.run("authRegister()");

  assert.equal(bodies[0].username, "bea");
  assert.equal(app.run("cloud.account"), "bea");
});

test("creating an account without a username points at the create form's own field", async () => {
  const app = load({}, { fetch: async () => { throw new Error("no request expected"); } });
  app.el("#authNewPass").value = "a throwaway phrase";
  app.el("#authSecret").value = "open sesame";
  await app.run("authRegister()");

  assert.match(app.run("S.status"), /Enter a username, a password and the setup secret/);
  assert.equal(app.el("#authNewUser").focused, true);
});

test("a conflict offers Keep this device, survives a reload, and pauses autosave", async () => {
  const code = "AI103-KEEP-KEEP-KEEP-KEEP";
  const calls = [];
  const backups = [];
  let remoteAt = 500;
  const fetchStub = async (url, init = {}) => {
    const base = Number(init.headers["x-base-updated-at"]);
    calls.push(base);
    backups.push(init.headers["x-backup"]);
    if (base !== remoteAt) return new Response(JSON.stringify({ error: "conflict", updatedAt: remoteAt }), { status: 409 });
    remoteAt = 900;
    return new Response(JSON.stringify({ updatedAt: remoteAt }), { status: 200 });
  };
  const app = load({ "ai103.sync.v1": JSON.stringify({ code, lastAt: 100 }) }, { fetch: fetchStub });
  const qid = app.json("QUESTIONS[0].id");
  app.run(`recordAnswer(${JSON.stringify(qid)}, QUESTIONS[0].answer, true)`);

  assert.equal(await app.run("cloudUpload({ silent: true })"), false);
  assert.equal(app.run("cloud.state"), "conflict");
  assert.equal(app.run("cloud.remoteAt"), 500, "the server's updatedAt is kept from the 409");
  assert.match(app.run("cloudPanel()"), /data-act="cloud-keep"/);
  app.run("S.mode = 'practice'");
  assert.match(app.run("cloudBanner()"), /Cloud sync is paused/, "other pages warn too");
  app.run("S.mode = 'progress'");

  const reloaded = load({ "ai103.sync.v1": app.store.get("ai103.sync.v1") }, { fetch: fetchStub });
  assert.equal(reloaded.run("cloud.state"), "conflict", "a reload does not show Synced");
  assert.match(reloaded.run("cloudLabel()"), /changed elsewhere/);

  app.run("setTimeout = () => 42; cloudTimer = 0; queueCloudUpload()");
  assert.equal(app.run("cloudTimer"), 0, "autosave does not queue while in conflict");

  app.run("ask = async o => { globalThis.askText = o.text; return true; }");
  await app.click({ act: "cloud-keep" });
  assert.match(app.run("askText"), /This device has 1 tracked question/, "the dialog says what this device holds");
  assert.equal(calls.at(-1), 500, "Keep sends the cloud copy's updatedAt as the base");
  assert.equal(backups.at(-1), "1", "Keep forces a backup of the copy it replaces");
  assert.equal(backups[0], undefined, "autosaves do not force one");
  assert.equal(app.run("cloud.state"), "synced");
  assert.equal(app.run("cloud.lastAt"), 900);
  assert.equal(JSON.parse(app.store.get("ai103.sync.v1")).conflict, undefined, "the stored conflict is cleared");
  app.run("queueCloudUpload()");
  assert.equal(app.run("cloudTimer"), 42, "autosave resumes once resolved");
});

test("creating a sync code uploads this device straight away", async () => {
  const puts = [];
  const fetchStub = async (url, init = {}) => {
    puts.push({ method: init.method, base: init.headers["x-base-updated-at"] });
    return new Response(JSON.stringify({ updatedAt: 77 }), { status: 200 });
  };
  const app = load({}, { fetch: fetchStub });
  await app.click({ act: "cloud-new" });
  assert.match(app.run("cloud.code"), /^AI103(-[A-Z0-9]{4}){4}$/);
  assert.deepEqual(puts, [{ method: "PUT", base: "0" }]);
  assert.equal(app.run("cloud.lastAt"), 77);
  assert.match(app.run("S.status"), /Sync code created/, "the code stays on screen to write down");
});

test("a full cloud says so plainly instead of a bare error code", async () => {
  const app = load({}, { fetch: async () => new Response(JSON.stringify({ error: "storage_full" }), { status: 507 }) });
  app.run("cloud.code = 'AI103-FULL-FULL-FULL-FULL'; saveCloud()");
  assert.equal(await app.run("cloudUpload()"), false);
  assert.match(app.run("S.status"), /Cloud sync is full.*Export progress/);
});

test("cloud history keeps only the ten newest versions", async () => {
  const db = fakeD1();
  const env = { DB: db, ASSETS: { fetch: async () => new Response("asset") } };
  const code = "AI103-RETN-RETN-RETN-RETN";
  const url = "https://study.example/api/progress";
  let base = 0;

  for (let i = 0; i < 12; i++){
    const body = JSON.stringify({ v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: { i }, labs: {} });
    const res = await worker.fetch(new Request(url, {
      method: "PUT",
      headers: {
        authorization: "Bearer " + code,
        "content-type": "application/json",
        "x-base-updated-at": String(base),
        "x-backup": "1"
      },
      body
    }), env);
    assert.equal(res.status, 200, "write " + i);
    base = (await res.json()).updatedAt;
    await new Promise(resolve => setTimeout(resolve, 2));
  }

  assert.equal(db.history.filter(h => h.code === code).length, 10, "pruning keeps ten");
  const list = await worker.fetch(new Request(url + "/history", { headers: { authorization: "Bearer " + code } }), env);
  assert.equal((await list.json()).versions.length, 10);
});

test("restore reports a local copy that could not be saved", async () => {
  const remote = { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {} };
  const fetchStub = async (url, init = {}) => {
    if (url.endsWith("/api/progress/history/7")){
      return new Response(JSON.stringify({ payload: remote, updatedAt: 100 }), { status: 200 });
    }
    if ((init.method || "GET") === "PUT"){
      return new Response(JSON.stringify({ updatedAt: 456 }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
  };

  const app = load({}, { fetch: fetchStub, failProgressWrite: true });
  app.run("cloud.code = 'AI103-IIII-IIII-IIII-IIII'; saveCloud()");
  assert.equal(await app.run("cloudRestoreNow('AI103-IIII-IIII-IIII-IIII', cloudGen, 7, progressRev)"), false);
  assert.match(app.run("S.status"), /could not save it/);
  assert.equal(app.run("storageOk"), false);
});

test("restore uploads before adopting and keeps progress saved mid-upload", async () => {
  let releasePut;
  const putGate = new Promise(resolve => { releasePut = resolve; });
  let putStarted = false;
  const remote = { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {} };
  const fetchStub = async (url, init = {}) => {
    if (url.endsWith("/api/progress/history/7")){
      return new Response(JSON.stringify({ payload: remote, updatedAt: 100 }), { status: 200 });
    }
    if ((init.method || "GET") === "PUT"){
      putStarted = true;
      await putGate;
      return new Response(JSON.stringify({ updatedAt: 456 }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
  };

  const app = load({}, { fetch: fetchStub });
  app.run("cloud.code = 'AI103-HHHH-HHHH-HHHH-HHHH'; saveCloud()");
  const qid = app.json("QUESTIONS[0].id");
  const restore = app.run("cloudRestoreNow('AI103-HHHH-HHHH-HHHH-HHHH', cloudGen, 7, progressRev)");
  for (let i = 0; i < 20 && !putStarted; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(putStarted, true);
  assert.deepEqual(app.json("saved.questions"), {}, "the backup is not adopted before the upload finishes");

  app.run(`recordAnswer(${JSON.stringify(qid)}, QUESTIONS[0].answer, true)`);
  releasePut();
  assert.equal(await restore, false);
  assert.ok(app.json("Object.keys(saved.questions)").includes(qid), "new local work survives");
  assert.match(app.run("S.status"), /newer progress/);
});

/* ---------- exam skill breakdown ---------- */

test("exam skill rows count correct and missed, weakest ratio first", () => {
  const app = load();
  app.run("startExam()");
  const untouched = app.json("examSkillRows(S.exam)");
  assert.equal(untouched.reduce((n, r) => n + r.total, 0), 51);
  assert.ok(untouched.every(r => r.correct === 0 && r.missed === r.total));

  app.run("S.exam.picks = Object.fromEntries(S.exam.queue.slice(0, 10).map(q => [q.id, q.answer]))");
  const mixed = app.json("examSkillRows(S.exam)");
  assert.equal(mixed.reduce((n, r) => n + r.correct, 0), 10);
  assert.equal(mixed.reduce((n, r) => n + r.missed, 0), 41);
  for (let i = 1; i < mixed.length; i++){
    const a = mixed[i - 1], b = mixed[i];
    assert.ok(a.correct * b.total - b.correct * a.total <= 0, "rows are sorted by the correct ratio");
  }
});

test("the skill panel shows no-answer, all-correct and capped missed states", async () => {
  const app = load();
  const skills = ["RAG", "Guardrails", "RBAC", "Translation", "Inpainting", "Speech to text", "Content Understanding", "Deployment types", "Evaluation"];
  app.run(`S.exam = { queue: ${JSON.stringify(skills)}.map(s => QUESTIONS.find(q => q.skill === s)), picks: {}, flags: {}, dwell: {} };`);

  assert.match(app.run("examSkillPanel(S.exam)"), /No answers were recorded in this attempt/);
  assert.doesNotMatch(app.run("examSkillPanel(S.exam)"), /\d+ skills<\/span>/, "no miss count before any answer");

  app.run("S.exam.picks = Object.fromEntries(S.exam.queue.map(q => [q.id, q.answer]))");
  assert.match(app.run("examSkillPanel(S.exam)"), /Every skill in this attempt was fully correct/);

  app.run("S.exam.picks = Object.fromEntries(S.exam.queue.map(q => [q.id, [q.options.findIndex((_, i) => !q.answer.includes(i))]]))");
  const html = app.run("examSkillPanel(S.exam)");
  assert.match(html, /Showing the 8 weakest of 9 skills with a miss/);
  assert.equal((html.match(/data-act="skill"/g) || []).length, 8);
  assert.match(html, /data-domain="genai" data-skill="RAG"/);
  assert.match(app.run("examResults(S.exam)"), /Skills behind the misses/, "the panel is wired into the results screen");

  await app.click({ act: "skill", domain: "genai", skill: "RAG" });
  assert.equal(app.run("S.mode"), "practice");
  assert.equal(app.run("S.filters.domain"), "genai");
  assert.equal(app.run("S.filters.skill"), "RAG");
});

/* ---------- recommended gap set ---------- */

test("the recommended next step is the gap set until every question is seen", async () => {
  const app = load();
  const first = app.json("nextAction()");
  assert.equal(first.mode, "practice", "a brand-new learner gets one small set, not a gap lecture");
  assert.equal(first.label, "Start 20 questions");
  app.run("recordAnswer(QUESTIONS[0].id, QUESTIONS[0].answer, true)");
  const next = app.json("nextAction()");
  assert.equal(next.act, "gap-set");
  assert.equal(next.label, "Practise 20 gap questions");
  assert.match(next.copy, /^20 questions from 20 skills you have not fully covered\./);
  app.run("render()");
  const html = app.html();
  const rec = html.slice(html.indexOf('class="nextup"'), html.indexOf('<div class="stats">'));
  assert.match(rec, /data-act="gap-set"/);
  assert.doesNotMatch(rec, /data-mode=/, "the gap button does not carry a mode");
  assert.match(rec, /Practise 20 gap questions/);

  app.run("S.practice = { queue: [QUESTIONS[0]], idx: 0, answers: {}, finished: false };");
  assert.equal(app.run("nextAction().mode"), "practice", "a queue already started still wins");

  const full = load();
  full.run("saved.questions = Object.fromEntries(QUESTIONS.map(q => [q.id, { attempts: 1, wrongs: 0, box: 0, due: Date.now() + 86400000, lastCorrect: true, lastAnswered: 1 }]))");
  assert.equal(full.run("nextAction().mode"), "practice");
  assert.equal(full.run("nextAction().act"), undefined, "no gap recommendation when every question is seen");

  const one = load();
  const ids = one.json("QUESTIONS.map(q => q.id)");
  one.run(`saved.questions = Object.fromEntries(${JSON.stringify(ids.slice(0, -1))}.map(id => [id, { attempts: 1, wrongs: 0, box: 0, due: Date.now() + 86400000, lastCorrect: true, lastAnswered: 1 }]))`);
  const single = one.json("nextAction()");
  assert.equal(single.label, "Practise 1 gap question");
  assert.match(single.copy, /^1 question from 1 skill you have not fully covered\./);

  const four = load();
  const rbac = four.json("QUESTIONS.filter(q => q.skill === 'RBAC').map(q => q.id)");
  const allIds = four.json("QUESTIONS.map(q => q.id)");
  const seen = allIds.filter(id => !rbac.slice(0, 4).includes(id));
  four.run(`saved.questions = Object.fromEntries(${JSON.stringify(seen)}.map(id => [id, { attempts: 1, wrongs: 0, box: 0, due: Date.now() + 86400000, lastCorrect: true, lastAnswered: 1 }]))`);
  const many = four.json("nextAction()");
  assert.equal(many.label, "Practise 4 gap questions");
  assert.match(many.copy, /^4 questions from 1 skill you have not fully covered\./);
});

/* ---------- flagged review ---------- */

test("results review flagged questions that were answered correctly", async () => {
  const app = load();
  app.run("startExam()");
  app.run(`const q0 = S.exam.queue[0], q1 = S.exam.queue[1];
    S.exam.picks = { [q0.id]: q0.answer, [q1.id]: [q1.options.findIndex((_, i) => !q1.answer.includes(i))] };
    S.exam.flags = { [q0.id]: true, [q1.id]: true };
    S.exam.idx = 2;`);
  const ids = app.json("S.exam.queue.slice(0, 2).map(q => q.id)");
  app.run("finishExam()");

  const html = app.html();
  assert.match(html, /Flagged for review/);
  assert.match(html, /Flagged · correct/);
  assert.match(html, /Practise flagged \(1\)/);
  const panel = html.slice(html.indexOf("Flagged for review"), html.indexOf("Past attempts"));
  const missedPanel = html.slice(html.indexOf("Questions to review"), html.indexOf("Flagged for review"));
  assert.match(panel, /You flagged these during the exam and answered them correctly\. They are still worth a second look\./);
  assert.match(panel, /data-act="practise-missed" data-ids="/);
  assert.match(panel, new RegExp(ids[0]), "the flagged correct question is listed");
  assert.doesNotMatch(panel, new RegExp(ids[1]), "a flagged miss stays in Questions to review only");
  assert.match(missedPanel, new RegExp(ids[1]), "the flagged miss is still in Questions to review");
  assert.doesNotMatch(panel, /Copy re-learn prompt/, "a correct answer gets no wrong-answer prompt");

  await app.click({ act: "practise-missed", ids: ids[0] });
  assert.equal(app.run("S.mode"), "practice");
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)"), [ids[0]]);

  const empty = load();
  empty.run("startExam(); finishExam()");
  assert.doesNotMatch(empty.html(), /Flagged for review/);
});

test("review details can carry a tag and omit the re-learn prompt", () => {
  const app = load();
  const html = app.run("reviewDetails([{ q: QUESTIONS[0], picked: [0], tag: 'Flagged · correct', copy: false }])");
  assert.match(html, /<span class="badge accent">Flagged · correct<\/span>/);
  assert.doesNotMatch(html, /Copy re-learn prompt/);
  assert.match(app.run("reviewDetails([{ q: QUESTIONS[0], picked: [] }])"), /Copy re-learn prompt/);
});

/* ---------- Quick 10 ---------- */

test("Quick 10 caps the filtered pool and keeps the filters", async () => {
  const app = load();
  app.run("setMode('practice')");
  assert.match(app.html(), /Quick 10 \(10\)/);
  await app.click({ act: "quick10" });
  assert.equal(app.json("S.practice.queue.length"), 10);
  assert.equal(app.run("S.status"), "Quick set: 10 questions.");
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "Quick set: 10 questions.");
  assert.equal(app.run("S.practice.idx"), 0);
  assert.deepEqual(app.json("S.practice.answers"), {});

  app.run("S.filters.domain = 'plan'; S.filters.skill = 'all'; render()");
  await app.click({ act: "quick10" });
  assert.equal(app.json("S.practice.queue.length"), 10);
  assert.ok(app.json("S.practice.queue.map(q => q.domain)").every(d => d === "plan"));
  assert.equal(app.run("S.filters.domain"), "plan", "the filter survives the quick set");
});

test("Quick 10 replaces an in-progress set and handles one question", async () => {
  const app = load();
  app.run("setMode('practice'); S.practice.idx = 7; S.practice.answers = { x: {} }; S.practice.picked = [0]; S.practice.submitted = true;");
  await app.click({ act: "quick10" });
  assert.equal(app.run("S.mode"), "practice");
  assert.equal(app.run("S.practice.idx"), 0);
  assert.deepEqual(app.json("S.practice.answers"), {});
  assert.deepEqual(app.json("S.practice.picked"), []);
  assert.equal(app.run("S.practice.submitted"), false);

  const one = load();
  const id = one.json("QUESTIONS[0].id");
  one.run(`setMode('practice'); S.filters.search = ${JSON.stringify(id)}; render()`);
  assert.equal(one.json("filteredPool().length"), 1);
  assert.match(one.html(), /Quick 10 \(1\)/);
  await one.click({ act: "quick10" });
  assert.equal(one.run("S.status"), "Quick set: 1 question.");
  assert.equal(one.json("S.practice.queue.length"), 1);
});

test("Quick 10 uses the whole pool when it is smaller than ten", async () => {
  const app = load();
  app.run("setMode('practice'); S.filters = { domain: 'plan', skill: 'Architecture', mistakes: false, guesses: false, code: false, search: '' }; render()");
  const n = app.json("filteredPool().length");
  assert.ok(n > 0 && n < 10);
  assert.match(app.html(), new RegExp(`Quick 10 \\(${n}\\)`));
  await app.click({ act: "quick10" });
  assert.equal(app.json("S.practice.queue.length"), n);
  assert.equal(app.run("S.status"), `Quick set: ${n} question${n === 1 ? '' : 's'}.`);
});

test("Quick 10 is disabled and inert on an empty pool", async () => {
  const app = load();
  app.run("setMode('practice'); S.filters.search = 'zzzz-no-match'; render()");
  assert.match(app.html(), /data-act="quick10" disabled/);
  app.run("S.status = 'unchanged'");
  const before = app.run("S.practice.queue.length");
  await app.click({ act: "quick10" });
  assert.equal(app.run("S.status"), "unchanged");
  assert.equal(app.run("S.practice.queue.length"), before, "the previous session is untouched");
});

/* ---------- recurring misses ---------- */

test("recurring misses count question occurrences and the attempts that missed them", async () => {
  const app = load();
  const ids = app.json("['RAG', 'Guardrails', 'RBAC'].map(s => QUESTIONS.find(q => q.skill === s).id)");
  app.run(`saved.exams = [
    { at: 1, answered: 51, correct: 40, total: 51, domains: {}, missed: [${JSON.stringify(ids[0])}, ${JSON.stringify(ids[1])}, 'NOPE'] },
    { at: 2, answered: 51, correct: 41, total: 51, domains: {}, missed: [${JSON.stringify(ids[0])}, ${JSON.stringify(ids[2])}] }
  ]`);

  const rows = app.json("recurringMisses()");
  assert.equal(rows[0].skill, "RAG");
  assert.equal(rows[0].misses, 2);
  assert.equal(rows[0].exams, 2);
  assert.equal(rows.length, 3, "unknown ids are ignored");

  const html = app.run("progressView()");
  const panel = html.slice(html.indexOf("Skills you keep missing"));
  assert.match(panel, /Skills you keep missing/);
  assert.match(panel, /missed 2 times in 2 attempts/);
  assert.equal((panel.match(/data-act="skill"/g) || []).length, 3);
  assert.match(panel, /data-act="skill" data-domain="genai" data-skill="RAG"/);
  assert.match(panel, /Counted from your last 20 finished exams\. Choose a skill to practise it\./);

  await app.click({ act: "skill", domain: "genai", skill: "RAG" });
  assert.equal(app.run("S.filters.skill"), "RAG");

  const one = load();
  one.run(`saved.exams = [{ at: 1, answered: 51, correct: 40, total: 51, domains: {}, missed: [${JSON.stringify(ids[0])}] }]`);
  assert.doesNotMatch(one.run("progressView()"), /Skills you keep missing/, "one attempt is not a pattern");
});

test("recurring misses dedupe within an attempt and cap at eight rows", () => {
  const app = load();
  const id = app.json("QUESTIONS[0].id");
  app.run(`saved.exams = [
    { at: 1, answered: 51, correct: 40, total: 51, domains: {}, missed: [${JSON.stringify(id)}, ${JSON.stringify(id)}] },
    { at: 2, answered: 51, correct: 40, total: 51, domains: {}, missed: [${JSON.stringify(id)}] }
  ]`);
  const row = app.json("recurringMisses()")[0];
  assert.equal(row.misses, 2, "one per attempt, duplicates ignored");
  assert.equal(row.exams, 2);

  const split = load();
  const rag = split.json("QUESTIONS.filter(q => q.skill === 'RAG').slice(0, 4).map(q => q.id)");
  const guard = split.json("QUESTIONS.filter(q => q.skill === 'Guardrails').slice(0, 2).map(q => q.id)");
  split.run(`saved.exams = [
    { at: 1, answered: 51, correct: 40, total: 51, domains: {}, missed: [${JSON.stringify(rag[0])}, ${JSON.stringify(rag[1])}, ${JSON.stringify(guard[0])}] },
    { at: 2, answered: 51, correct: 40, total: 51, domains: {}, missed: [${JSON.stringify(guard[1])}] }
  ]`);
  const rows = split.json("recurringMisses()");
  const ragRow = rows.find(r => r.skill === "RAG");
  assert.equal(ragRow.misses, 2);
  assert.equal(ragRow.exams, 1);
  const ties = split.json("recurringMisses().filter(r => r.skill === 'RAG' || r.skill === 'Guardrails')");
  assert.equal(ties[0].skill, "Guardrails", "equal misses: the skill missed in more attempts comes first");
  const splitPanel = split.run("progressView()").slice(split.run("progressView()").indexOf("Skills you keep missing"));
  assert.match(splitPanel, /missed 2 times in 1 attempt/, "the row separates misses from attempts");

  const primary = load();
  const rag3 = primary.json("QUESTIONS.filter(q => q.skill === 'RAG').slice(0, 3).map(q => q.id)");
  const guard2 = primary.json("QUESTIONS.filter(q => q.skill === 'Guardrails').slice(0, 2).map(q => q.id)");
  primary.run(`saved.exams = [
    { at: 1, answered: 51, correct: 40, total: 51, domains: {}, missed: ${JSON.stringify([...rag3, guard2[0]])} },
    { at: 2, answered: 51, correct: 40, total: 51, domains: {}, missed: [${JSON.stringify(guard2[1])}] }
  ]`);
  assert.equal(primary.json("recurringMisses()[0].skill"), "RAG", "more misses beats more attempts");

  const many = load();
  const ids = many.json("['RAG', 'Guardrails', 'RBAC', 'Translation', 'Inpainting', 'Speech to text', 'Content Understanding', 'Deployment types', 'Evaluation'].map(s => QUESTIONS.find(q => q.skill === s && (s !== 'Content Understanding' || q.domain === 'vision')).id)");
  many.run(`saved.exams = [
    { at: 1, answered: 51, correct: 40, total: 51, domains: {}, missed: ${JSON.stringify(ids)} },
    { at: 2, answered: 51, correct: 40, total: 51, domains: {}, missed: [] }
  ]`);
  const panel = many.run("progressView()").slice(many.run("progressView()").indexOf("Skills you keep missing"));
  assert.match(panel, /Showing the 8 most-missed of 9 skills\./);
  assert.equal((panel.match(/class="rowcard"/g) || []).length, 8, "the message and the row count agree");
  const order = [...panel.matchAll(/data-skill="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(order, ["Deployment types", "Guardrails", "RBAC", "Evaluation", "RAG", "Content Understanding", "Inpainting", "Speech to text"],
    "ties follow DOMAINS order then skill name, and the ninth row is cut");
});

/* ---------- notes export ---------- */

test("notes export writes the note, code, answer and source", async () => {
  const app = load();
  app.run("download = (name, body) => { globalThis.__out = body; globalThis.__name = name; }");
  const codeQ = app.json("QUESTIONS.find(q => q.code && q.domain !== 'plan')");
  const plainQ = app.json("QUESTIONS.find(q => q.domain === 'plan' && !q.code)");
  const labels = app.json("Object.fromEntries(DOMAINS.map(d => [d.id, d.label]))");
  app.run(`saveNote(${JSON.stringify(codeQ.id)}, 'remember <b>this</b>')`);
  const hostile = "first line\n\n## Injectable heading\r## CR heading\n\n```\nswallow";
  app.run(`saveNote(${JSON.stringify(plainQ.id)}, ${JSON.stringify(hostile)})`);
  await app.click({ act: "export-notes" });

  const md = app.run("globalThis.__out");
  assert.match(app.run("globalThis.__name"), /^ai103-notes-\d{4}-\d{2}-\d{2}\.md$/);
  assert.match(md, /^# AI-103 — notes to review/);
  assert.match(md, /## Plan and manage/);
  assert.match(md, new RegExp("## " + labels[codeQ.domain].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(md, /### .* · /);
  assert.ok(md.includes(codeQ.stem), "the stem is included");
  assert.ok(md.includes(plainQ.stem), "every note's stem is included");
  assert.ok(md.includes(codeQ.explanation), "the explanation is included");
  assert.match(md, /```\w+\n/);
  assert.match(md, /\*\*My note:\*\*/);
  assert.match(md, /> remember <b>this<\/b>/);
  assert.match(md, /> ## Injectable heading/, "a heading inside a note is quoted, not a section");
  assert.match(md, /> ## CR heading/, "a lone CR cannot start an unquoted line");
  assert.doesNotMatch(md, /\n## Injectable heading/, "a note cannot add a domain section");
  assert.doesNotMatch(md, /\n```\nswallow/, "a fence inside a note cannot swallow the file");
  assert.match(md, /\*\*Correct:\*\*/);
  assert.match(md, /\[Microsoft source\]\(https:\/\/learn\.microsoft\.com/);
  assert.equal(app.run("S.status"), "Notes exported.");

  const empty = load();
  empty.run("download = () => { globalThis.__out = 'written'; }");
  empty.run("exportNotes()");
  assert.equal(empty.run("S.status"), "No notes to export.");
  assert.equal(empty.run("globalThis.__out"), undefined, "an empty export writes no file");
});

/* ---------- note search ---------- */

test("a plain all-domain practice set follows the exam domain weights", () => {
  const app = load();
  app.run("S.filters = { domain: 'all', skill: 'all', mistakes: false, sure: false, guesses: false, trouble: false, starred: false, code: false, fix: false, format: false, search: '' }; S.setSize = 20; buildPracticeSet()");
  const counts = app.json("S.practice.queue.reduce((m, q) => (m[q.domain] = (m[q.domain] || 0) + 1, m), {})");
  assert.deepEqual(counts, { plan: 6, genai: 7, vision: 3, text: 2, info: 2 });
  assert.equal(app.run("S.practice.queue.length"), 20);

  app.run("S.filters.domain = 'info'; buildPracticeSet()");
  assert.deepEqual(app.json("S.practice.queue.map(q => q.domain).filter((d, i, a) => a.indexOf(d) === i)"), ["info"], "a domain filter stays even");
});

test("practice search also matches your notes, with the other filters", () => {
  const app = load();
  const id = app.json("QUESTIONS[0].id");
  const otherDomain = app.json("QUESTIONS.find(q => q.domain !== QUESTIONS[0].domain).domain");
  app.run(`saveNote(${JSON.stringify(id)}, 'Retry-After Zebra')`);
  app.run("S.filters = { domain: 'all', skill: 'all', mistakes: false, guesses: false, code: false, search: 'zebra' }");
  assert.deepEqual(app.json("filteredPool().map(q => q.id)"), [id]);

  app.run("S.filters.search = 'penguin'");
  assert.equal(app.json("filteredPool().length"), 0);

  app.run(`S.filters = { domain: ${JSON.stringify(otherDomain)}, skill: 'all', mistakes: false, guesses: false, code: false, search: 'zebra' }`);
  assert.equal(app.json("filteredPool().length"), 0, "the domain filter still applies");

  app.run(`S.filters.domain = ${JSON.stringify(app.json("QUESTIONS[0].domain"))}`);
  assert.deepEqual(app.json("filteredPool().map(q => q.id)"), [id]);

  app.run("setMode('practice')");
  assert.match(app.html(), /placeholder="Question text, id, skill, note, or code"/);
});

/* ---------- next due ---------- */

test("Drill shows the next future due date and ignores past dues", () => {
  const app = load();
  app.run("setMode('drill')");
  assert.equal(app.run("nextDue()"), null);
  assert.match(app.html(), /Next due<\/span><b>—<\/b>/);

  const id = app.json("QUESTIONS[0].id");
  const other = app.json("QUESTIONS[1].id");
  const third = app.json("QUESTIONS[2].id");
  const midnight = n => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayKeyOf = ts => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const d1 = midnight(1), d2 = midnight(2), d3 = midnight(3);
  app.run(`saved.questions = {
    [${JSON.stringify(id)}]: { attempts: 1, wrongs: 0, box: 0, due: Date.now() - 86400000, lastCorrect: false, lastAnswered: 1 },
    [${JSON.stringify(other)}]: { attempts: 1, wrongs: 0, box: 0, due: ${d3}, lastCorrect: true, lastAnswered: 1 },
    [${JSON.stringify(third)}]: { attempts: 1, wrongs: 0, box: 0, due: ${d2}, lastCorrect: true, lastAnswered: 1 }
  }`);
  assert.equal(app.run("nextDue()"), d2, "the earliest future due wins");
  app.run("render()");
  const key2 = dayKeyOf(d2);
  assert.match(app.html(), new RegExp(key2 + " \\(in 2 days\\)"));

  app.run(`saved.questions[${JSON.stringify(other)}].due = ${d1}; render()`);
  assert.match(app.html(), new RegExp(dayKeyOf(d1) + " \\(in 1 day\\)"));

  app.run(`saved.questions = { [${JSON.stringify(id)}]: { attempts: 1, wrongs: 0, box: 0, due: Date.now() - 86400000, lastCorrect: false, lastAnswered: 1 } }; render()`);
  assert.equal(app.run("nextDue()"), null);
  assert.match(app.html(), /Next due<\/span><b>—<\/b>/);
});

/* ---------- trouble spots: repeat misses ---------- */

function seedTrouble(app){
  const ids = app.json("QUESTIONS.slice(0, 6).map(q => q.id)");
  const base = over => ({ box: 0, due: Date.now() + 86400000, attempts: 2, wrongs: 0, lastPicked: [], lastAnswered: 1, lastCorrect: false, lastGuessed: false, note: '', ...over });
  app.run(`saved.questions = {
    [${JSON.stringify(ids[0])}]: ${JSON.stringify(base({ box: 1, attempts: 5, wrongs: 3, lastAnswered: 300 }))},
    [${JSON.stringify(ids[1])}]: ${JSON.stringify(base({ box: 2, attempts: 4, wrongs: 2, lastAnswered: 400 }))},
    [${JSON.stringify(ids[2])}]: ${JSON.stringify(base({ box: 0, attempts: 2, wrongs: 1 }))},
    [${JSON.stringify(ids[3])}]: ${JSON.stringify(base({ box: 0, attempts: 3, wrongs: 2, lastAnswered: 100 }))},
    [${JSON.stringify(ids[4])}]: ${JSON.stringify(base({ attempts: 0, wrongs: 2 }))}
  }`);
  return ids;
}

test("trouble spots are questions missed at least twice and not yet solid", () => {
  const app = load();
  const ids = seedTrouble(app);
  assert.deepEqual(app.json("troubleList().map(x => x.q.id)"), [ids[0], ids[3]]);
  assert.equal(app.run("troubleCount()"), 2);

  app.run(`saved.questions[${JSON.stringify(ids[0])}].box = 2`);
  assert.deepEqual(app.json("troubleList().map(x => x.q.id)"), [ids[3]], "two correct answers in a row retire a question");

  app.run("saved.questions = {}");
  assert.equal(app.run("troubleCount()"), 0);
});

test("Progress shows trouble spots and recommends them over coverage gaps", () => {
  const app = load();
  seedTrouble(app);
  app.run("render()");
  assert.match(app.html(), /Trouble spots/);
  assert.match(app.html(), /Practise 2 trouble spots/);

  const next = app.json("nextAction()");
  assert.equal(next.act, "trouble-set");
  assert.match(next.title, /2 repeat misses/);
});

test("the trouble panel shows at most five rows and names the rest", () => {
  const app = load();
  const ids = app.json("QUESTIONS.slice(0, 6).map(q => q.id)");
  const records = Object.fromEntries(ids.map((id, i) => [id, {
    box: 0, due: Date.now() + 86400000, attempts: 4, wrongs: 2 + i,
    lastPicked: [], lastAnswered: i + 1, lastCorrect: false, lastGuessed: false, note: ''
  }]));
  app.run(`saved.questions = ${JSON.stringify(records)}`);
  const panel = app.run("troublePanel()");
  assert.equal((panel.match(/data-act="practise-missed"/g) || []).length, 5);
  assert.match(panel, /Showing the 5 most-missed of 6/);
});

test("live work and due reviews outrank trouble spots", () => {
  const app = load();
  const ids = seedTrouble(app);

  app.run(`saved.questions[${JSON.stringify(ids[4])}] = { box: 0, due: 0, attempts: 1, wrongs: 0, lastPicked: [], lastAnswered: 1, lastCorrect: false, lastGuessed: false, note: '' }`);
  assert.equal(app.json("nextAction()").mode, "drill", "a due review comes first");

  app.run(`saved.questions[${JSON.stringify(ids[4])}].due = Date.now() + 86400000; S.practice = { queue: [QUESTIONS[0]], idx: 0, picked: [], guessed: false, submitted: false, answers: {}, finished: false }`);
  assert.equal(app.json("nextAction()").mode, "practice", "a live practice set comes first");

  app.run("S.practice = null; S.exam = { finished: false }");
  assert.equal(app.json("nextAction()").mode, "exam", "a live exam comes first");
});

test("the Trouble spots filter combines with domain and clears", async () => {
  const app = load();
  const ids = seedTrouble(app);
  const dom = app.json("QUESTIONS[0].domain");

  app.run("S.filters.trouble = true; buildPracticeSet()");
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)").sort(), [ids[0], ids[3]].sort());

  const expected = app.json(`[${JSON.stringify(ids[0])}, ${JSON.stringify(ids[3])}].filter(id => QUESTION_BY_ID.get(id).domain === ${JSON.stringify(dom)})`);
  app.run(`S.filters.domain = ${JSON.stringify(dom)}; buildPracticeSet()`);
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)").sort(), expected.sort());

  app.run("S.filters.domain = 'all'; S.filters.trouble = true; setMode('practice')");
  assert.match(app.html(), /Trouble spots \(2\)/);
  assert.match(app.html(), /trouble spots/);
  await app.click({ act: "trouble" });
  assert.equal(app.run("S.filters.trouble"), false);
  assert.equal(app.run("S.practice.queue.length"), 20);
});

test("Practise trouble spots starts a one-off set of exactly those questions", async () => {
  const app = load();
  const ids = seedTrouble(app);
  app.run("render()");
  await app.click({ act: "trouble-set" });
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)").sort(), [ids[0], ids[3]].sort());
  assert.match(app.run("S.status"), /Trouble spots: 2 questions/);
  assert.equal(app.run("S.filters.trouble"), false, "the one-off set clears the filter");
});

/* ---------- cheat sheet ---------- */

test("the cheat sheet lists every card by section", () => {
  const app = load();
  assert.match(html, /data-mode="study">Study/);
  app.run("setMode('study')");
  assert.match(app.html(), /data-mode="cheat">Open cheat sheet/);
  app.run("setMode('cheat')");
  const page = app.html();
  assert.match(page, /Every decision table on one page/);
  assert.equal((page.match(/class="rowcard cheatrow"/g) || []).length, app.json("CARDS.length"));
  for (const s of app.json("CARD_SECTIONS")) assert.ok(page.includes(s.label), s.label);
});

test("cheat sheet section chips, search, and clear narrow the reference", async () => {
  const app = load();
  const sec = app.json("CARD_SECTIONS[3]");
  app.run("setMode('cheat')");

  await app.click({ act: "cheat-section", value: sec.id });
  assert.equal(app.run("S.cheatSection"), sec.id);
  assert.equal((app.run("cheatView()").match(/cheatrow/g) || []).length, sec.count);

  app.run("S.cheatSection = 'all'; S.cheatSearch = 'retry-after'");
  assert.ok(app.run("cheatCards().length") >= 1);
  assert.ok(app.run("cheatCards().every(c => (c.front + ' ' + c.back).toLowerCase().includes('retry-after'))"));
  assert.match(app.run("cheatView()"), new RegExp("Showing " + String.fromCharCode(92) + "d+ of " + CARD_COUNT + " rows for “retry-after”"));

  app.run("S.cheatSearch = 'zzzz-no-such-term'; render()");
  assert.match(app.html(), /No rows match/);

  await app.click({ act: "cheat-clear" });
  assert.equal(app.run("S.cheatSearch"), "");
  assert.equal(app.run("S.cheatSection"), "all");
  assert.equal((app.html().match(/class="rowcard cheatrow"/g) || []).length, app.json("CARDS.length"));
});

test("recall home links to the cheat sheet", async () => {
  const app = load();
  app.run("setMode('drill'); openRecallHome()");
  assert.match(app.html(), /data-act="open-cheat">Open cheat sheet/);
  await app.click({ act: "open-cheat" });
  assert.equal(app.run("S.mode"), "cheat");
  assert.match(app.html(), /Every decision table on one page/);
});

test("cheat search waits for IME composition to finish before rerendering", async () => {
  const app = load();
  app.run("setMode('cheat')");
  const before = app.html();

  await app.input("cheatSearch", "429", true);
  assert.equal(app.run("S.cheatSearch"), "429");
  assert.equal(app.html(), before, "the composing input element is not replaced");

  await app.input("cheatSearch", "429", false);
  assert.match(app.html(), new RegExp("Showing " + String.fromCharCode(92) + "d+ of " + CARD_COUNT + " rows for “429”"));
});


/* ---------- study chapters ---------- */

test("markdown renders what the chapters use and escapes everything else", () => {
  const html = renderMarkdown([
    "# Title", "", "## Head", "", "Plain **bold** and `a<b` and [Learn](https://learn.microsoft.com/x) and [bad](javascript:alert(1)).",
    "", "- [ ] todo", "- item", "  - nested", "", "| A | B |", "|---|---|", "| 1 \\| 2 | <script>x</script> |", "",
    "> quote", "", "```python", "x = '<y>'", "```", "", "See `04-agents.md` and `99-none.md`.", ""
  ].join("\n"), new Set(["04-agents.md"]));
  assert.ok(!html.includes("<h1"), "the lone # is the page title");
  assert.match(html, /<h2 id="h-1">Head<\/h2>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<code>a&lt;b<\/code>/);
  assert.match(html, /<a href="https:\/\/learn\.microsoft\.com\/x" target="_blank" rel="noopener noreferrer">Learn<\/a>/);
  assert.ok(!/href="javascript/.test(html), "only https links");
  assert.match(html, /<li>☐ todo<\/li>/);
  assert.match(html, /<li>item<ul><li>nested<\/li><\/ul><\/li>/);
  assert.match(html, /<td>1 \| 2<\/td><td>&lt;script&gt;x&lt;\/script&gt;<\/td>/);
  assert.match(html, /<blockquote>quote<\/blockquote>/);
  assert.match(html, /<pre><code>x = &#39;&lt;y&gt;&#39;<\/code><\/pre>/);
  assert.match(html, /data-act="study-open" data-id="04-agents"/);
  assert.match(html, /<code>99-none\.md<\/code>/);
  assert.ok(!html.includes("<script"), "no raw HTML survives");
});

test("every study chapter renders, and a chapter is only listed once it is in the page", () => {
  const app = load();
  const chapters = app.json("DATA.chapters");
  assert.equal(chapters.length, 12);
  assert.deepEqual(chapters.map(c => c.id).slice(0, 2), ["01-exam-blueprint", "02-foundry-platform"]);
  for (const c of chapters) {
    assert.ok(c.title && c.html.length > 1000, c.id);
    assert.ok(!c.html.includes("<script"), c.id);
  }
  assert.ok(!chapters.some(c => c.id.startsWith("13-")), "the audit is not study material");
});

test("Study lists chapters, opens one, and the read tick saves, merges, resets and stays out of readiness", async () => {
  const app = load();
  app.run("setMode('study')");
  assert.match(app.html(), /0 of 12 read/);
  await app.click({ act: "study-open", id: "04-agents" });
  assert.equal(app.run("S.study"), "04-agents");
  assert.match(app.html(), /Mark as read[\s\S]*class="prose"/);
  const before = app.json("[weightedReadiness(), nextAction()]");
  app.run("toggleRead('04-agents', true)");
  assert.match(app.html(), /checked/);
  assert.equal(JSON.parse(app.store.get("ai103.progress.v1")).read["04-agents"], app.run("todayKey()"));
  assert.deepEqual(app.json("[weightedReadiness(), nextAction()]"), before);
  await app.click({ act: "study-open", id: "" });
  assert.match(app.html(), /1 of 12 read/);
  assert.deepEqual(app.json("sanitizeProgress({ v: 1, questions: {}, read: { '02-foundry-platform': '2026-10-01', '99-x': '2026-10-01', '03-generative-ai-apps': 'soon' } }).read"), { "02-foundry-platform": "2026-10-01" });
  assert.deepEqual(app.json("sanitizeProgress({ v: 1, questions: {} }).read"), {});
  const merged = app.json(`mergeProgress(
    { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {}, read: { '02-foundry-platform': '2026-10-05' } },
    { v: 1, questions: {}, cases: {}, cards: {}, exams: [], plan: {}, labs: {}, read: { '02-foundry-platform': '2026-10-02', '03-generative-ai-apps': '2026-10-03' } }).read`);
  assert.deepEqual(merged, { "02-foundry-platform": "2026-10-02", "03-generative-ai-apps": "2026-10-03" });
  app.run("resetAllProgress()");
  assert.deepEqual(app.json("saved.read"), {});
  app.run("toggleRead('nope', true)");
  assert.deepEqual(app.json("saved.read"), {});
});

test("explanations link to the chapter that teaches the domain, and case studies do not", async () => {
  const app = load();
  const title = id => app.json("DATA.chapters").find(c => c.id === id).title;
  const pick = (domain, skill) => app.json(`QUESTIONS.find(q => q.domain === '${domain}'${skill ? ` && q.skill === '${skill}'` : ""})`);
  const expected = { plan: "02-foundry-platform", vision: "05-computer-vision", text: "06-language-speech", info: "07-information-extraction" };
  for (const [domain, id] of Object.entries(expected)) {
    const q = pick(domain);
    assert.equal(app.run(`chapterFor(QUESTIONS.find(q => q.id === '${q.id}')).id`), id, domain);
  }
  assert.equal(app.run(`chapterFor(QUESTIONS.find(q => q.domain === 'genai' && q.skill === 'Agents')).id`), "04-agents");
  assert.equal(app.run(`chapterFor(QUESTIONS.find(q => q.domain === 'genai' && q.skill === 'RAG')).id`), "03-generative-ai-apps");
  assert.equal(app.run("chapterFor({ domain: 'none', skill: 'x' })"), null);
  assert.equal(app.run("chapterLink({ domain: 'none', skill: 'x' })"), "");
  const q = pick("genai", "Agents");
  const html = app.run(`reviewDetails([{ q: QUESTIONS.find(q => q.id === '${q.id}'), picked: [0] }])`);
  assert.ok(html.includes(`data-act="study-open" data-id="04-agents">Study: ${title("04-agents")} →`));
  await app.click({ act: "study-open", id: "04-agents" });
  assert.equal(app.run("S.mode"), "study");
});

test("Study search finds sections across chapters, opens one at its heading, and clears", async () => {
  const app = load();
  app.run("setMode('study')");
  assert.ok(!/class="rowcard"><div class="rowcard-main">\s*<button[^>]*data-head/.test(app.html()), "no results before a term");
  await app.input("studySearch", "previous_response_id");
  const hits = app.json("studyHits('previous_response_id').map(h => [h.sec.chapter.id, h.sec.head, h.snippet])");
  assert.ok(hits.length >= 1);
  assert.ok(hits.every(([, head, snip]) => /^h-\d+$/.test(head) && snip.toLowerCase().includes("previous_response_id")));
  assert.match(app.html(), /data-act="study-open" data-id="[^"]+" data-head="h-\d+"/);
  assert.match(app.html(), /section(s)? match/);
  assert.equal(app.json("studyHits('   ')").length, 0);
  assert.equal(app.json("studyHits('zzzz-no-such-term')").length, 0);
  // Entities decode, so a term with < or & still matches the source text.
  assert.ok(app.json("studyHits('<speak')").length >= 1 || app.json("studyHits('&')").length >= 1);
  await app.click({ act: "study-open", id: hits[0][0], head: hits[0][1] });
  assert.equal(app.run("S.study"), hits[0][0]);
  assert.ok(app.run("S.studySearch") === "previous_response_id", "the search is kept for the way back");
  await app.click({ act: "study-open", id: "" });
  await app.click({ act: "study-search-clear" });
  assert.equal(app.run("S.studySearch"), "");
  const sections = app.run("studySections().length");
  assert.ok(sections > 100, "sections " + sections);
  assert.ok(app.json("studySections()").every(s => s.text.length > 0 && !/[<>]/.test(s.title)));
});

/* ---------- offline shell ---------- */

function loadSw({ online = true, cached = null, assets = {}, failAdd = null } = {}) {
  const handlers = {}, store = new Map(), puts = [];
  if (cached) store.set("/quiz", cached);
  for (const [key, value] of Object.entries(assets)) store.set(key, value);
  const cache = {
    add: async u => { if (u === failAdd) throw new Error("missing " + u); puts.push(u); },
    put: async (k, v) => { puts.push(k); store.set(k, v); }
  };
  const sandbox = {
    self: { addEventListener: (t, fn) => { handlers[t] = fn; }, location: { origin: "https://x.test" }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: { open: async () => cache, keys: async () => ["ai103-v1", "ai103-v2"], delete: async k => { puts.push("delete " + k); }, match: async k => store.get(k) },
    fetch: async () => { if (!online) throw new Error("offline"); return { ok: true, clone() { return "copy"; } }; },
    Response: { error: () => "network-error" },
    URL,
  };
  vm.runInContext(readFileSync(path.join(site, "sw.js"), "utf8"), vm.createContext(sandbox));
  const fetchEvent = (url, { method = "GET", mode = "navigate" } = {}) => {
    let responded; const waits = [];
    handlers.fetch({ request: { url, method, mode }, respondWith: p => { responded = p; }, waitUntil: p => waits.push(p) });
    return { responded, settle: () => Promise.all(waits) };
  };
  return { handlers, puts, fetchEvent };
}

test("the service worker serves the cached page offline and never touches the API", async () => {
  const online = loadSw();
  const hit = online.fetchEvent("https://x.test/quiz");
  assert.equal((await hit.responded).ok, true);
  await hit.settle();
  assert.deepEqual(online.puts, ["/quiz"], "a good /quiz response refreshes the cache");
  const home = online.fetchEvent("https://x.test/");
  await home.responded; await home.settle();
  assert.deepEqual(online.puts, ["/quiz"], "only /quiz is cached");
  for (const [url, opts] of [["https://x.test/api/progress", {}], ["https://x.test/quiz", { method: "PUT" }], ["https://x.test/quiz", { mode: "cors" }], ["https://other.test/quiz", {}]]) {
    assert.equal(online.fetchEvent(url, opts).responded, undefined, url);
  }
  const offline = loadSw({ online: false, cached: "cached-page" });
  assert.equal(await offline.fetchEvent("https://x.test/quiz").responded, "cached-page");
  assert.equal(await offline.fetchEvent("https://x.test/").responded, "cached-page", "the root redirect falls back to the page too");
  assert.equal(await loadSw({ online: false }).fetchEvent("https://x.test/quiz").responded, "network-error", "nothing cached yet");
  const activate = loadSw();
  let done; activate.handlers.activate({ waitUntil: p => { done = p; } });
  await done;
  assert.deepEqual(activate.puts, ["delete ai103-v1"], "old caches go, the current one stays");
});

test("the worker precaches the shell and its icons on install", async () => {
  const sw = loadSw();
  let installed;
  sw.handlers.install({ waitUntil: p => { installed = p; } });
  await installed;
  assert.deepEqual(sw.puts,
    ["/quiz", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png",
      "/icon-192-maskable.png", "/icon-512-maskable.png", "/icon-180.png"],
    "the page is required, the app assets come with it");
});

test("the worker trades a missing icon for the page, but a missing page is fatal", async () => {
  const icon = loadSw({ failAdd: "/icon.svg" });
  let installed;
  icon.handlers.install({ waitUntil: p => { installed = p; } });
  await installed;
  assert.equal(icon.puts[0], "/quiz");
  assert.ok(!icon.puts.includes("/icon.svg"));
  const page = loadSw({ failAdd: "/quiz" });
  let failed;
  page.handlers.install({ waitUntil: p => { failed = p; } });
  await assert.rejects(failed);
});

test("the worker serves the precached icons offline and leaves other requests alone", async () => {
  const online = loadSw();
  const icon = online.fetchEvent("https://x.test/icon.svg", { mode: "no-cors" });
  assert.equal((await icon.responded).ok, true, "a cache miss fetches the icon");
  await icon.settle();
  assert.ok(online.puts.includes("/icon.svg"), "the background refresh updates the cache");
  const offline = loadSw({ online: false, assets: { "/icon.svg": "cached-icon" } });
  assert.equal(await offline.fetchEvent("https://x.test/icon.svg", { mode: "no-cors" }).responded,
    "cached-icon", "a precached icon works offline");
  const other = offline.fetchEvent("https://x.test/notes.txt", { mode: "no-cors" });
  assert.equal(other.responded, undefined, "non-shell assets stay outside the worker");
});

test("the page registers the worker only on a secure origin, and the CSP and manifest allow it", () => {
  const tpl = readFileSync(path.join(dir, "quiz.template.html"), "utf8");
  assert.match(tpl, /worker-src 'self'/);
  assert.match(tpl, /manifest-src 'self'/);
  assert.match(tpl, /'serviceWorker' in navigator && window\.isSecureContext && location\.protocol !== 'file:'/);
  const manifest = JSON.parse(readFileSync(path.join(site, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.start_url, "/quiz#progress");
  assert.ok(manifest.icons.some(i => i.src === "/icon.svg" && i.type === "image/svg+xml"));
});

test("the manifest keeps a stable identity, launch shortcuts, and a theme that matches the app", () => {
  const manifest = JSON.parse(readFileSync(path.join(site, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.id, "/quiz", "the id matches the old install identity");
  assert.equal(manifest.start_url, "/quiz#progress");
  assert.equal(manifest.lang, "en");
  assert.equal(manifest.dir, "ltr");
  assert.deepEqual(manifest.categories, ["education", "productivity"]);
  assert.equal(manifest.theme_color, "#10151d");
  assert.equal(manifest.background_color, "#0b1c34");
  assert.equal(manifest.launch_handler.client_mode, "navigate-existing");
  const app = load();
  for (const shortcut of manifest.shortcuts) {
    assert.match(shortcut.url, /^\/quiz#/, "a shortcut stays inside the app");
    assert.ok(app.run(`HASH_MODES.has(${JSON.stringify(shortcut.url.split("#")[1])})`), shortcut.url);
    const icon = readFileSync(path.join(site, shortcut.icons[0].src.slice(1)));
    assert.equal(icon.subarray(1, 4).toString("ascii"), "PNG");
    assert.equal(icon.readUInt32BE(16) + "x" + icon.readUInt32BE(20), "192x192");
  }
  assert.match(readFileSync(path.join(dir, "quiz.template.html"), "utf8"),
    /meta\.content = document\.documentElement\.dataset\.theme === 'dark' \? '#10151d' : '#f4f6f9'/,
    "the first paint sets the same theme color");
  app.run("prefs.theme = 'light'; applyPrefs()");
  assert.equal(app.el('meta[name="theme-color"]').content, "#f4f6f9");
  app.run("prefs.theme = 'dark'; applyPrefs()");
  assert.equal(app.el('meta[name="theme-color"]').content, "#10151d");
  assert.match(readFileSync(path.join(site, "quiz.html"), "utf8"),
    /<meta name="theme-color" content="#10151d" \/>/);
});

test("text size has three steps, old prefs still load, and unknown values fall back", () => {
  const app = load({ "ai103.prefs.v1": JSON.stringify({ v: 1, theme: "dark", text: "large" }) });
  assert.equal(app.run("prefs.text"), "large");
  app.run("prefs.text = 'xlarge'; applyPrefs()");
  assert.equal(app.run("document.documentElement.dataset.text"), "xlarge");
  const page = readFileSync(path.join(site, "quiz.html"), "utf8");
  assert.match(page, /<option value="xlarge">Largest<\/option>/);
  assert.match(page, /html\[data-text=xlarge\]\{--ts:1\.25\}/);
  assert.match(page, /\.feedback p\{[^}]*overflow-wrap:anywhere\}/,
    "long identifiers wrap in explanations at every size");
  assert.match(readFileSync(path.join(dir, "quiz.template.html"), "utf8"),
    /dataset\.text = \['large', 'xlarge'\]\.includes\(p\.text\) \? p\.text : 'normal'/,
    "the first paint accepts the largest step too");
  const bad = load({ "ai103.prefs.v1": JSON.stringify({ v: 1, text: "huge" }) });
  assert.equal(bad.run("prefs.text"), "normal");
});

test("the Settings text-size control saves the largest step and announces it", () => {
  const app = load();
  app.run("$('#prefText').listeners.change[0]({ target: { value: 'xlarge' } })");
  assert.equal(app.run("prefs.text"), "xlarge");
  assert.equal(app.run("document.documentElement.dataset.text"), "xlarge");
  assert.equal(app.json("JSON.parse(localStorage.getItem('ai103.prefs.v1')).text"), "xlarge");
  assert.match(app.run("$('#srStatus').textContent"), /largest/);
});

test("manifest shortcuts boot their view cold and follow a hash change", () => {
  for (const [hash, mode, marker] of [["#practice", "practice", /Practice/], ["#exam", "exam", /Exam/], ["#study", "study", /Study/]]) {
    const app = load({}, { hash });
    assert.equal(app.run("S.mode"), mode, hash);
    assert.match(app.html(), marker, hash);
  }
  const app = load({}, { hash: "#progress" });
  app.run("location.hash = '#study'");
  app.winFire("hashchange");
  assert.equal(app.run("S.mode"), "study");
  assert.match(app.html(), /Study/);
});

test("the icon set is complete: PNG any, maskable, apple touch, and a drawn mark", () => {
  const manifest = JSON.parse(readFileSync(path.join(site, "manifest.webmanifest"), "utf8"));
  const pngSize = src => {
    const bytes = readFileSync(path.join(site, src.slice(1)));
    assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG", src + " is a PNG");
    return bytes.readUInt32BE(16) + "x" + bytes.readUInt32BE(20);
  };
  for (const size of ["192x192", "512x512"]) {
    for (const purpose of ["any", "maskable"]) {
      const icon = manifest.icons.find(i => i.sizes === size && i.purpose === purpose);
      assert.ok(icon, size + " " + purpose + " icon is declared");
      assert.equal(icon.type, "image/png");
      assert.equal(pngSize(icon.src), size);
    }
  }
  const page = readFileSync(path.join(site, "quiz.html"), "utf8");
  const touch = /rel="apple-touch-icon" sizes="180x180" href="(\/icon-180\.png)"/.exec(page);
  assert.ok(touch, "the shipped page gives iOS an apple-touch-icon");
  assert.equal(pngSize(touch[1]), "180x180");
  const mark = readFileSync(path.join(site, "icon.svg"), "utf8");
  assert.ok(!mark.includes("<text"), "the icon is drawn, not a letter");
  assert.match(mark, /#0b1c34/);
  assert.match(mark, /#8db9ff/);
  const brand = /class="brandmark"[^>]*>([\s\S]*?)<\/span><span>AI-103/.exec(page);
  assert.ok(brand, "the shipped header has the brandmark");
  for (const [, d] of mark.matchAll(/ d="([^"]+)"/g))
    assert.ok(brand[1].includes(d), "the header brand uses the same drawn mark");
});

test("install: the offer appears only when the browser offers it, and Hide this is remembered", async () => {
  const app = load();
  assert.ok(!/Install AI-103/.test(app.html()), "no offer before the browser event");
  app.run("paintInstall()");
  assert.equal(app.el("#installBtn").hidden, true, "no button without a browser prompt");
  assert.match(app.run("$('#installState').textContent"), /browser offers Install/);
  app.run("$('#installState').textContent = 'stale'");
  await app.el("#settingsBtn").click();
  assert.match(app.run("$('#installState').textContent"), /browser offers Install/,
    "opening Settings refreshes the state");
  app.run("document.activeElement = $('#installBtn')");
  app.run("paintInstall()");
  assert.equal(app.el("#installState").focused, true, "focus moves off the button it hides");
  const page = readFileSync(path.join(site, "quiz.html"), "utf8");
  for (const id of ["installState", "installBtn", "installHint"]) assert.match(page, new RegExp('id="' + id + '"'));
  assert.match(page, /id="installState" role="status"/);
  assert.equal(app.el("#installBtn").listeners.click.length, 1, "the Settings button is wired");
  let prompted = 0, prevented = false;
  app.winFire("beforeinstallprompt", {
    preventDefault() { prevented = true; }, prompt() { prompted++; },
    userChoice: Promise.resolve({ outcome: "dismissed" })
  });
  assert.equal(prevented, true, "the browser's own banner is suppressed");
  assert.match(app.html(), /Install AI-103/);
  assert.match(app.html(), /data-act="install"/);
  assert.match(app.html(), /data-act="install-dismiss"/);
  assert.equal(app.el("#installBtn").hidden, false, "the prompt enables the Settings button");
  await app.click({ act: "install-dismiss" });
  assert.ok(!/Install AI-103/.test(app.html()));
  assert.equal(JSON.parse(app.store.get("ai103.prefs.v1")).installDismissed, true);
  assert.equal(prompted, 0, "Hide this does not open the browser prompt");
  const again = load(Object.fromEntries(app.store));
  again.winFire("beforeinstallprompt", {
    preventDefault() {}, prompt() {}, userChoice: Promise.resolve({ outcome: "dismissed" })
  });
  assert.ok(!/Install AI-103/.test(again.html()), "the dismissal survives a reload");
});

test("install: accepting defers to appinstalled, then stops offering", async () => {
  const app = load();
  let prompted = 0;
  app.winFire("beforeinstallprompt", {
    preventDefault() {}, prompt() { prompted++; }, userChoice: Promise.resolve({ outcome: "accepted" })
  });
  await app.click({ act: "install" });
  assert.equal(prompted, 1, "the browser prompt opens once");
  assert.equal(app.run("installed"), false, "accepting is not proof the install finished");
  assert.match(app.run("$('#installState').textContent"), /^Installing AI-103/);
  assert.ok(!/Install AI-103/.test(app.html()));
  app.winFire("appinstalled", {});
  assert.equal(app.run("installed"), true);
  assert.equal(app.run("installing"), false);
  assert.match(app.run("$('#installState').textContent"), /^Installed/);
});

test("install: a throwing browser prompt falls back without a dead button", async () => {
  const app = load();
  app.winFire("beforeinstallprompt", {
    preventDefault() {}, prompt() { throw new Error("no prompt"); }, userChoice: Promise.resolve({ outcome: "accepted" })
  });
  await app.click({ act: "install" });
  assert.equal(app.run("installPrompt"), null);
  assert.equal(app.el("#installBtn").hidden, true);
  assert.equal(app.run("$('#installState').textContent").includes("browser offers Install"), true);
  assert.ok(!/Install AI-103/.test(app.html()));
});

test("install: cancelling the browser prompt hides the offer and keeps honest guidance", async () => {
  const app = load();
  app.winFire("beforeinstallprompt", {
    preventDefault() {}, prompt() {}, userChoice: Promise.resolve({ outcome: "dismissed" })
  });
  await app.click({ act: "install" });
  assert.equal(app.run("prefs.installDismissed"), true);
  assert.equal(app.run("installPrompt"), null);
  assert.equal(app.el("#installBtn").hidden, true);
  assert.match(app.run("$('#installState').textContent"), /browser offers Install/);
  assert.ok(!/Install AI-103/.test(app.html()));
});

test("offline: the chip speaks only when the connection drops, and Settings reports the saved copy", async () => {
  const app = load({}, { onLine: false });
  assert.equal(app.el("#netChip").hidden, false, "an offline boot shows the chip");
  app.run("navigator.onLine = true");
  app.winFire("online");
  assert.equal(app.el("#netChip").hidden, true);
  assert.match(app.run("$('#srStatus').textContent"), /Back online/);
  app.run("navigator.onLine = false");
  app.winFire("offline");
  assert.equal(app.el("#netChip").hidden, false);
  assert.match(app.run("$('#srStatus').textContent"), /Offline\. The app keeps working/);
  const page = readFileSync(path.join(site, "quiz.html"), "utf8");
  for (const id of ["netChip", "reloadBtn", "offlineState"]) assert.match(page, new RegExp('id="' + id + '"'));
  await app.run("paintOffline()");
  assert.match(app.run("$('#offlineState').textContent"), /needs a browser with service workers/);
  app.run("$('#offlineState').textContent = 'stale'");
  await app.el("#settingsBtn").click();
  assert.match(app.run("$('#offlineState').textContent"), /needs a browser with service workers/,
    "opening Settings refreshes the offline copy status");
  const cached = load({}, { swController: true, offlineCached: true });
  await cached.run("paintOffline()");
  assert.match(cached.run("$('#offlineState').textContent"), /ready/);
  const missing = load({}, { swController: true, offlineCached: false });
  await missing.run("paintOffline()");
  assert.match(missing.run("$('#offlineState').textContent"), /not saved/);
  const ready = load({}, { swController: true, offlineCached: true });
  ready.run("$('#settingsDlg').open = true; $('#offlineState').textContent = 'stale'; refreshOfflineWhenReady();");
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(ready.run("$('#offlineState').textContent"), /ready/, "a ready worker refreshes the open dialog");
  const file = load({}, { file: true });
  await file.run("paintOffline()");
  assert.match(file.run("$('#offlineState').textContent"), /this file works offline/);
  const insecure = load({}, { insecure: true });
  await insecure.run("paintOffline()");
  assert.match(insecure.run("$('#offlineState').textContent"), /hosted HTTPS site/);
});

test("update: a new worker offers a reload instead of swapping silently", async () => {
  const app = load({}, { swController: true });
  assert.equal(app.run("updateOffered"), false);
  app.swFire("controllerchange");
  assert.equal(app.run("updateOffered"), true);
  assert.equal(app.el("#reloadBtn").hidden, false);
  await app.el("#reloadBtn").click();
  assert.equal(app.swListeners.reloaded, true, "Reload asks the browser to reload");
});

test("install: iPhone and iPad get Add to Home Screen guidance, and a standalone window is installed", () => {
  const ios = load({}, { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15" });
  ios.run("paintInstall()");
  assert.equal(ios.el("#installBtn").hidden, true);
  assert.equal(ios.el("#installHint").hidden, false);
  const ipad = load({}, {
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
    maxTouchPoints: 5
  });
  ipad.run("paintInstall()");
  assert.equal(ipad.el("#installHint").hidden, false, "iPadOS reports a Macintosh user agent");
  const chrome = load({}, { displayMode: "standalone" });
  assert.equal(chrome.run("installed"), true);
  chrome.run("paintInstall()");
  assert.match(chrome.run("$('#installState').textContent"), /^Installed/);
  const file = load({}, { file: true });
  file.run("paintInstall()");
  assert.match(file.run("$('#installState').textContent"), /hosted site/, "a file copy never promises an install menu");
});

test("Reading suggests the weakest domain's unread chapter, then pack order, and goes quiet when all are read", async () => {
  const app = load();
  assert.equal(app.run("readNext().chapter.id"), "02-foundry-platform", "no history: pack order");
  assert.match(app.run("progressView()"), /0 of 12 chapters read[\s\S]*Read next: <strong>02 — /);
  assert.ok(!/Your weakest domain/.test(app.run("readingPanel()")), "no answers, so no weakest-domain claim");
  // Make every domain but vision solid: vision becomes the weakest, so 05 comes first.
  const now = Date.now();
  const questions = Object.fromEntries(app.json("QUESTIONS").filter(q => q.domain !== "vision").map(q => [q.id, { box: 2, due: now + 1e9, attempts: 1, wrongs: 0, lastPicked: [], lastAnswered: now, lastCorrect: true }]));
  app.run(`saved.questions = ${JSON.stringify(questions)}`);
  assert.equal(app.run("readNext().chapter.id"), "05-computer-vision");
  assert.match(app.run("readingPanel()"), /Your weakest domain is Computer vision\. Read next/);
  app.run("toggleRead('05-computer-vision', true)");
  assert.notEqual(app.run("readNext().chapter.id"), "05-computer-vision");
  assert.equal(app.run("readNext().chapter.id"), "02-foundry-platform", "next weakest tied at zero gap goes in pack order");
  for (const c of app.json("DATA.chapters")) app.run(`toggleRead('${c.id}', true)`);
  assert.equal(app.run("readNext()"), null);
  assert.match(app.run("readingPanel()"), /12 of 12 chapters read[\s\S]*Every chapter is read/);
  app.run("setMode('progress')");
  await app.click({ act: "study-open", id: "08-decision-tables" });
  assert.equal(app.run("S.mode"), "study");
});

test("a chapter offers a capped practice set from its own questions, and chapters without questions offer none", async () => {
  const app = load();
  const ids = id => app.json(`chapterQuestions('${id}').map(q => q.id)`);
  assert.equal(ids("05-computer-vision").length, byDomainCount("vision"));
  assert.equal(ids("07-information-extraction").length, byDomainCount("info"));
  assert.ok(ids("04-agents").length > 0 && ids("03-generative-ai-apps").length > 0);
  assert.equal(ids("04-agents").length + ids("03-generative-ai-apps").length, byDomainCount("genai"), "genai splits cleanly between 03 and 04");
  assert.equal(ids("08-decision-tables").length, 0);
  app.run("S.study = '08-decision-tables'; setMode('study')");
  assert.ok(!app.html().includes("study-practise"), "no button without questions");
  app.run("S.study = '02-foundry-platform'");
  app.run("render()");
  assert.match(app.html(), /data-act="study-practise" data-id="02-foundry-platform">Practise 20 questions from this chapter/);
  await app.click({ act: "study-practise", id: "02-foundry-platform" });
  assert.equal(app.run("S.mode"), "practice");
  assert.equal(app.run("S.practice.queue.length"), 20);
  const planIds = new Set(ids("02-foundry-platform"));
  assert.ok(app.json("S.practice.queue.map(q => q.id)").every(id => planIds.has(id)));
  assert.equal(new Set(app.json("S.practice.queue.map(q => q.id)")).size, 20);
});

test("page names in the final-week plan, the weak-domain hint and the labs note open the chapter in Study", async () => {
  const app = load();
  assert.equal(app.run("mdLinks('see 04-agents.md and 99-nope.md and 11-labs.md')"),
    'see <a href="#" data-act="study-open" data-id="04-agents">04-agents.md</a> and 99-nope.md and <a href="#" data-act="study-open" data-id="11-labs">11-labs.md</a>');
  assert.equal(app.run("mdLinks('plain text')"), "plain text");
  const inDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  app.run(`saved.plan = { examDate: '${inDays(6)}' }`);
  const html = app.run("planPanel()");
  assert.match(html, /From the final week plan in <a href="#" data-act="study-open" data-id="12-exam-day">12-exam-day\.md<\/a>\./);
  assert.match(app.run("labsPanel()"), /data-id="11-labs">11-labs\.md<\/a>/);
  await app.click({ act: "study-open", id: "12-exam-day" });
  assert.equal(app.run("S.study"), "12-exam-day");
});

test("a chapter opens with an outline of its sections, and a jump keeps the chapter and targets the heading", async () => {
  const app = load();
  for (const c of app.json("DATA.chapters")) {
    const outline = app.run(`chapterOutline(DATA.chapters.find(c => c.id === '${c.id}'))`);
    const h2s = (c.html.match(/<h2 id="h-\d+">/g) || []).length;
    if (h2s < 2) { assert.equal(outline, "", c.id); continue; }
    assert.equal((outline.match(/data-head="h-\d+"/g) || []).length, h2s, c.id);
    assert.ok(!outline.includes("<script"), c.id);
  }
  app.run("S.study = '04-agents'; setMode('study')");
  assert.match(app.html(), /On this page \(\d+\)[\s\S]*1\. What an agent is[\s\S]*class="prose"/);
  await app.click({ act: "study-open", id: "04-agents", head: "h-2" });
  assert.equal(app.run("S.study"), "04-agents");
});

test("chapters show a reading-time estimate, and Reading totals the unread minutes", () => {
  const app = load();
  const mins = app.json("DATA.chapters.map(c => chapterMinutes(c))");
  assert.equal(mins.length, 12);
  assert.ok(mins.every(m => Number.isInteger(m) && m >= 1 && m < 90), JSON.stringify(mins));
  const words = app.json("DATA.chapters.map(c => plain(c.html).split(' ').length)");
  assert.ok(words.every((w, i) => mins[i] === Math.max(1, Math.round(w / 200))));
  app.run("setMode('study')");
  assert.equal((app.html().match(/About \d+ min[ <]/g) || []).length, 12);
  const total = mins.reduce((a, b) => a + b, 0);
  assert.match(app.run("readingPanel()"), new RegExp(`${total} min for everything unread`));
  app.run("toggleRead('02-foundry-platform', true)");
  assert.match(app.run("readingPanel()"), new RegExp(`${total - mins[1]} min for everything unread`));
});

test("past attempts draw a score trend against the pass line once there are two attempts", () => {
  const app = load();
  const exam = (at, correct) => ({ at, correct, total: 51, answered: 51, domains: {}, missed: [], expiredAway: false });
  app.run(`saved.exams = sanitizeExams([${JSON.stringify(exam(1, 20))}])`);
  assert.ok(!app.run("examHistoryPanel()").includes("<svg"), "one attempt has no trend");
  app.run(`saved.exams = sanitizeExams([${JSON.stringify(exam(1, 20))}, ${JSON.stringify(exam(2, 36))}, ${JSON.stringify(exam(3, 51))}])`);
  const html = app.run("examHistoryPanel()");
  assert.match(html, /<svg viewBox="0 0 320 96" role="img" aria-label="Exam scores across 3 attempts: 39%, 71%, 100%\. Study threshold 70%\."/);
  assert.equal((html.match(/<circle /g) || []).length, 3);
  const pts = html.match(/polyline points="([^"]+)"/)[1].split(" ").map(p => p.split(",").map(Number));
  assert.ok(pts.every(([x, y]) => x >= 8 && x <= 312 && y >= 8 && y <= 88), "inside the frame");
  assert.ok(pts[2][1] < pts[1][1] && pts[1][1] < pts[0][1], "higher score sits higher");
  assert.match(html, /Dashed line: 70% study threshold/);
  assert.match(html, /not a prediction of your official exam score/);
});

test("the chapter list shows how many of a chapter's questions are solid", () => {
  const app = load();
  app.run("setMode('study')");
  assert.match(app.html(), /04 — Agents[\s\S]*?questions solid/);
  const ids = app.json("chapterQuestions('05-computer-vision').map(q => q.id)");
  assert.equal(app.run("chapterMastery('05-computer-vision')"), ` · 0 of ${ids.length} questions solid`);
  assert.equal(app.run("chapterMastery('08-decision-tables')"), "", "no questions, no mastery text");
  const now = Date.now();
  const rec = box => ({ box, due: now + 1e9, attempts: 1, wrongs: 0, lastPicked: [], lastAnswered: now, lastCorrect: true });
  app.run(`saved.questions = ${JSON.stringify({ [ids[0]]: rec(2), [ids[1]]: rec(1), [ids[2]]: rec(3) })}`);
  assert.equal(app.run("chapterMastery('05-computer-vision')"), ` · 2 of ${ids.length} questions solid`, "box 1 is not solid");
  assert.equal(app.run("chapterMastery('04-agents')"), ` · 0 of ${app.run("chapterQuestions('04-agents').length")} questions solid`);
});

test("in Study, [ and ] step between chapters and / reaches the search box, without touching other modes", () => {
  const app = load();
  app.run("setMode('study')");
  assert.equal(app.key("/"), true, "/ on the list is taken");
  assert.equal(app.key("]"), false, "the list has no next chapter");
  assert.equal(app.run("S.study"), null);
  app.run("S.study = '02-foundry-platform'; render()");
  app.key("]");
  assert.equal(app.run("S.study"), "03-generative-ai-apps");
  app.key("[");
  app.key("[");
  assert.equal(app.run("S.study"), "01-exam-blueprint");
  app.key("[");
  assert.equal(app.run("S.study"), "01-exam-blueprint", "no chapter before the first");
  app.run("S.study = '12-exam-day'");
  app.key("]");
  assert.equal(app.run("S.study"), "12-exam-day", "no chapter after the last");
  assert.equal(app.key("/"), false, "/ inside a chapter is left alone");
  app.key("]", { tagName: "INPUT" });
  assert.equal(app.run("S.study"), "12-exam-day");
  app.run("setMode('progress')");
  app.key("]");
  assert.equal(app.run("S.study"), "12-exam-day", "other modes ignore the keys");
});

test("late questions keep their answer positions when more are added (a pinned snapshot)", () => {
  // These were fixed when they shipped. A new late question goes in a new, higher-numbered q-*.json file and
  // appends here; if this fails after an edit to the build, saved answers for these questions would no longer line up.
  const pinned = {"PLAN-39":2,"PLAN-40":1,"PLAN-41":0,"PLAN-42":2,"PLAN-43":3,"PLAN-44":1,"PLAN-45":0,"GEN-48":3,"GEN-49":2,"GEN-50":0,"GEN-51":1,"GEN-52":2,"VIS-20":1,"VIS-21":2,"VIS-22":0,"VIS-23":3,"VIS-24":3,"VIS-25":0,"TXT-22":0,"TXT-23":1,"TXT-24":3,"TXT-25":2,"TXT-26":1,"TXT-27":0,"TXT-28":3};
  const byId = new Map(bank.map(q => [q.id, q]));
  for (const [id, index] of Object.entries(pinned)) {
    assert.ok(byId.get(id)?.late, id + " is still marked late");
    assert.deepEqual(byId.get(id).answer, [index], id);
  }
  const late = bank.filter(q => q.late && q.type === "single");
  assert.ok(late.length >= Object.keys(pinned).length);
  assert.ok(bank.filter(q => q.late && q.type === "single").every(q => q.options.length === 4 && q.answer.length === 1));
});

/* ---------- ordering and per-row question formats ---------- */

test("order and rows questions exist, and the build stores them in the shape the app expects", () => {
  const order = bank.filter(q => q.type === "order"), rows = bank.filter(q => q.type === "rows");
  assert.ok(order.length >= 2 && rows.length >= 3);
  for (const q of order) {
    assert.deepEqual([...q.answer].sort((a, b) => a - b), q.options.map((_, i) => i), q.id + " answer is a permutation");
    assert.notDeepEqual(q.answer, q.options.map((_, i) => i), q.id + " is not shown already in order");
  }
  for (const q of rows) {
    assert.equal(q.answer.length, q.rows.length, q.id);
    assert.equal(q.rows.reduce((n, r) => n + r.n, 0), q.options.length, q.id);
    q.answer.forEach((a, r) => assert.ok(a >= q.rows[r].start && a < q.rows[r].start + q.rows[r].n, q.id + " row " + r));
  }
});

test("an ordering answer must be in sequence, so the right items in the wrong order is wrong", () => {
  const app = load();
  const id = bank.find(q => q.type === "order").id;
  app.run(`globalThis.q = QUESTION_BY_ID.get("${id}")`);
  assert.equal(app.run("isRight(q, q.answer.slice())"), true);
  assert.equal(app.run("isRight(q, q.answer.slice().reverse())"), false);
  assert.equal(app.run("pickComplete(q, q.answer.slice(0, -1))"), false);
  assert.equal(app.run("pickComplete(q, q.answer.slice())"), true);
  // clicking appends, clicking a picked item removes it and the later ones close up
  assert.deepEqual(app.json("nextPick(q, [2, 0], 1)"), [2, 0, 1]);
  assert.deepEqual(app.json("nextPick(q, [2, 0, 1], 0)"), [2, 1]);
  // an edited order is a different answer, so a second exam attempt is not treated as unchanged
  assert.equal(app.run("samePick(q, [0, 1, 2], [2, 1, 0])"), false);
  assert.match(app.run("ansStr(q, q.answer)"), / → /);
});

test("a rows answer needs one choice in every row, and choosing again in a row replaces it", () => {
  const app = load();
  const id = bank.find(q => q.type === "rows").id;
  app.run(`globalThis.q = QUESTION_BY_ID.get("${id}")`);
  assert.equal(app.run("isRight(q, q.answer.slice())"), true);
  assert.equal(app.run("pickComplete(q, q.answer.slice(0, -1))"), false);
  const other = app.run("q.rows[0].start + ((q.answer[0] - q.rows[0].start + 1) % q.rows[0].n)");
  assert.deepEqual(app.json(`nextPick(q, q.answer.slice(), ${other})`).length, app.json("q.rows.length"), "one pick per row");
  assert.equal(app.run(`isRight(q, nextPick(q, q.answer.slice(), ${other}))`), false);
  assert.match(app.run("ansStr(q, q.answer)"), /^1[A-Z], 2[A-Z]/);
});

test("practice will not submit an unfinished ordering, then scores a finished one and records the sequence", () => {
  const app = load();
  const id = bank.find(q => q.type === "order").id;
  app.run(`S.practice = { queue: [QUESTION_BY_ID.get("${id}")], idx: 0, picked: [], guessed: false, submitted: false, answers: {}, finished: false }; S.mode = "practice"`);
  app.run("S.practice.picked = QUESTION_BY_ID.get('" + id + "').answer.slice(0, 2); submitAnswer()");
  assert.equal(app.run("S.practice.submitted"), false, "incomplete");
  assert.match(app.run("practiceView()"), /data-act="submit" disabled/);
  app.run("S.practice.picked = QUESTION_BY_ID.get('" + id + "').answer.slice().reverse(); submitAnswer()");
  assert.equal(app.run("S.practice.answers['" + id + "'].correct"), false);
  assert.deepEqual(app.json("saved.questions['" + id + "'].lastPicked"), app.json("QUESTION_BY_ID.get('" + id + "').answer.slice().reverse()"));
  assert.match(app.run("practiceView()"), /Belongs at step/);
});

test("rows render as a labelled group per row and an ordering shows each pick's step number", () => {
  const app = load();
  const row = bank.find(q => q.type === "rows"), ord = bank.find(q => q.type === "order");
  app.run(`globalThis.r = QUESTION_BY_ID.get("${row.id}"); globalThis.o = QUESTION_BY_ID.get("${ord.id}")`);
  const rowHtml = app.run("optionRows(r, [])");
  assert.equal((rowHtml.match(/<fieldset class="rowq">/g) || []).length, row.rows.length);
  assert.match(rowHtml, /<legend>1\. /);
  const ordHtml = app.run("optionRows(o, [o.answer[0], o.answer[1]])");
  assert.match(ordHtml, /<span class="letter" aria-hidden="true">1<\/span>/);
  assert.match(ordHtml, /<span class="letter" aria-hidden="true">2<\/span>/);
  assert.match(app.run("pickHint(o)"), /in order/);
  assert.match(app.run("pickHint(r)"), /every row/);
});

test("an exam in progress keeps the order a person clicked after a reload", () => {
  const app = load();
  const ord = bank.find(q => q.type === "order");
  app.run("startExam()");
  app.run(`S.exam.queue[0] = QUESTION_BY_ID.get("${ord.id}"); S.exam.idx = 0; S.mode = "exam"`);
  for (const i of [...ord.answer].reverse()) app.run(`togglePick(${i}, false)`);
  const snap = JSON.parse(app.store.get("ai103.exam.v1"));
  assert.deepEqual(snap.picks[ord.id], [...ord.answer].reverse(), "saved in click order");
  assert.deepEqual(app.json(`loadExamSnapshot().picks["${ord.id}"]`), [...ord.answer].reverse(), "restored in click order");
});

test("an ordering pick tells a screen reader its step, and Practice search finds a row's wording", () => {
  const app = load();
  const ord = bank.find(q => q.type === "order"), row = bank.find(q => q.type === "rows");
  app.run(`globalThis.o = QUESTION_BY_ID.get("${ord.id}")`);
  const html = app.run("optionRows(o, [o.answer[1], o.answer[0]])");
  assert.match(html, /<span class="sr-only">Step 1: <\/span>/);
  assert.match(html, /<span class="sr-only">Step 2: <\/span>/);
  assert.doesNotMatch(app.run("optionRows(o, [])"), /Step \d/);
  app.run(`S.filters = { domain: "all", skill: "all", mistakes: false, guesses: false, trouble: false, code: false, search: ${JSON.stringify(row.rows[0].label.slice(0, 25))} }`);
  assert.ok(app.json("filteredPool().map(q => q.id)").includes(row.id));
});

test("the right option is not the longest far more often than chance (a cue that would inflate every score)", () => {
  const singles = [...bank, ...JSON.parse(readFileSync(path.join(gen, "questions.json"), "utf8")).cases.flatMap(c => c.questions)].filter(q => q.type === "single");
  const longest = singles.filter(q => {
    const L = q.options.map(o => o.length), right = L[q.answer[0]];
    return right > Math.max(...L.filter((_, i) => i !== q.answer[0]));
  }).length;
  // Chance is about a quarter; the bank started at 71%. A new batch that drifts back up fails here: lengthen its distractors.
  assert.ok(longest / singles.length <= 0.4, `right option is the longest in ${longest}/${singles.length}`);
});

test("the Build list & rows chip narrows Practice to the two exam formats and clears with the other filters", async () => {
  const app = load();
  app.run("setMode('practice')");
  const formats = bank.filter(q => q.type === "order" || q.type === "rows").length;
  assert.ok(app.html().includes("Build list &amp; rows (" + formats + ")"));
  await app.click({ act: "format" });
  assert.equal(app.run("S.filters.format"), true);
  assert.equal(app.run("S.practice.queue.length"), Math.min(20, formats));
  assert.ok(app.json("S.practice.queue").every(q => q.type === "order" || q.type === "rows"));
  await app.click({ act: "clear-filters" });
  assert.equal(app.run("S.filters.format"), false);
  assert.equal(app.run("S.practice.queue.length"), 20);
});

test("every question renders, scores, exports and builds a re-learn prompt without a missing value", () => {
  const app = load();
  const problems = app.json(`(() => {
    const out = [];
    let own = ''; const bad = (id, what, text) => { const t = String(text); for (const w of ['undefined', 'NaN', '[object']) if (t.includes(w) && !own.includes(w)) out.push(id + ' ' + what); };
    for (const q of [...QUESTIONS, ...CASES.flatMap(c => c.questions)]) {
      own = JSON.stringify(q);   // wording the question itself contains is not a missing value
      const right = q.answer.slice();
      // a plausible wrong pick: the right pick reversed for an ordering, otherwise the first option of each row / the first option
      const wrong = q.type === 'order' ? right.slice().reverse()
        : q.type === 'rows' ? q.rows.map(r => r.start + ((right[q.rows.indexOf(r)] - r.start + 1) % r.n))
        : [(right[0] + 1) % q.options.length];
      if (isRight(q, wrong) && q.type !== 'multi') out.push(q.id + ' wrong pick scored right');
      if (!isRight(q, right)) out.push(q.id + ' right pick scored wrong');
      if (!pickComplete(q, right)) out.push(q.id + ' answer not complete');
      for (const picked of [[], right, wrong]) {
        bad(q.id, 'optionRows', optionRows(q, picked));
        bad(q.id, 'optionRows feedback', optionRows(q, picked, { feedback: true, disabled: true }));
        bad(q.id, 'review', reviewDetails([{ q, picked }]));
        bad(q.id, 'prompt', buildLearnPrompt(q, picked, '', ''));
      }
      bad(q.id, 'ansStr', ansStr(q, right));
      bad(q.id, 'pickHint', pickHint(q));
      if (q.type === 'rows' || q.type === 'order') bad(q.id, 'optionList', optionList(q).join(' '));
    }
    return out;
  })()`);
  assert.deepEqual(problems, []);
});

test("a saved pick outside a question's options is dropped on load, so the mistakes export cannot throw", () => {
  const row = bank.find(q => q.type === "rows");
  const record = { box: 0, due: Date.now(), attempts: 1, wrongs: 1, lastPicked: [0, 99, -1, 1.5], lastAnswered: 1, lastCorrect: false, lastGuessed: false, note: "" };
  const app = load({ "ai103.progress.v1": JSON.stringify({ v: 1, questions: { [row.id]: record }, cases: {}, cards: {}, exams: [], plan: {}, labs: {} }) });
  assert.deepEqual(app.json(`saved.questions["${row.id}"].lastPicked`), [0]);
  assert.doesNotThrow(() => app.run(`ansStr(QUESTION_BY_ID.get("${row.id}"), saved.questions["${row.id}"].lastPicked)`));
});

test("a damaged exam snapshot with two picks in one row, or a repeated step, loses that answer on restore", () => {
  const app = load();
  const row = bank.find(q => q.type === "rows"), ord = bank.find(q => q.type === "order");
  app.run("startExam()");
  app.run(`S.exam.queue[0] = QUESTION_BY_ID.get("${row.id}"); S.exam.queue[1] = QUESTION_BY_ID.get("${ord.id}"); saveExam()`);
  const snap = JSON.parse(app.store.get("ai103.exam.v1"));
  snap.picks[row.id] = [row.rows[0].start, row.rows[0].start + 1];       // both picks in row 1
  snap.picks[ord.id] = [ord.answer[0], ord.answer[0]];                    // one step twice
  app.store.set("ai103.exam.v1", JSON.stringify(snap));
  assert.deepEqual(app.json(`Object.keys(loadExamSnapshot().picks).filter(id => id === "${row.id}" || id === "${ord.id}")`), []);
});

test("a half-finished ordering or rows answer does not count as answered in the exam", () => {
  const app = load();
  const row = bank.find(q => q.type === "rows"), ord = bank.find(q => q.type === "order");
  app.run("startExam()");
  app.run(`S.exam.queue = [QUESTION_BY_ID.get("${row.id}"), QUESTION_BY_ID.get("${ord.id}")]; S.exam.picks = {}`);
  const before = app.run("examAnswered(S.exam)");
  app.run(`S.exam.picks["${row.id}"] = [QUESTION_BY_ID.get("${row.id}").answer[0]]; S.exam.picks["${ord.id}"] = [QUESTION_BY_ID.get("${ord.id}").answer[0]]`);
  assert.equal(app.run("examAnswered(S.exam)"), before, "one pick of several is not an answer");
  app.run(`S.exam.picks["${row.id}"] = QUESTION_BY_ID.get("${row.id}").answer.slice(); S.exam.picks["${ord.id}"] = QUESTION_BY_ID.get("${ord.id}").answer.slice()`);
  assert.equal(app.run("examAnswered(S.exam)"), before + 2);
});

/* ---------- weak-spot exam ---------- */

test("a weak-spot draw fills each domain with unseen, then missed, then lowest-box questions", () => {
  const app = load();
  const [seen, missed, solid] = app.json(`(() => {
    // ordering/rows questions are swapped out of a draw by the harness, so they must never be drawn: sort them last
    const ids = byDomain(QUESTIONS, 'vision').sort((a, b) => (a.type === 'order' || a.type === 'rows') - (b.type === 'order' || b.type === 'rows')).map(q => q.id);
    const at = (id, box, ok) => { saved.questions[id] = { box, due: 0, attempts: 1, wrongs: ok ? 0 : 1, lastPicked: [0], lastAnswered: 1, lastCorrect: ok, lastGuessed: false, note: '' }; };
    // leave only 3 vision questions unseen: 2 more than the 7 slots must come from missed, then low box
    const keep = ids.slice(0, 3);
    ids.slice(3, 10).forEach(id => at(id, 0, false));
    ids.slice(10).forEach(id => at(id, 3, true));
    return [keep, ids.slice(3, 10), ids.slice(10)];
  })()`);
  for (let i = 0; i < 5; i++) {
    const vision = app.json("drawExam(true).filter(q => q.domain === 'vision').map(q => q.id)");
    assert.equal(vision.length, 7);
    assert.ok(seen.every(id => vision.includes(id)), "every unseen question is drawn first");
    assert.equal(vision.filter(id => missed.includes(id)).length, 4, "missed ones fill the remaining slots");
    assert.equal(vision.filter(id => solid.includes(id)).length, 0, "solid ones are not drawn while weaker ones remain");
  }
  assert.equal(app.run("drawExam(true).filter(q => !q.caseId).length"), 51);
});

test("a weak-spot paper is flagged in its snapshot and history, and compared only with its own kind", () => {
  const app = load();
  startExamWith(app, { 0: "right" });
  app.run("startExam(true)");
  assert.equal(app.run("S.exam.focus"), true);
  assert.equal(JSON.parse(app.store.get("ai103.exam.v1")).focus, true);
  assert.equal(app.run("loadExamSnapshot().focus"), true, "a resumed paper stays a weak-spot paper");
  app.run("finishExam()");
  assert.equal(app.run("saved.exams[0].focus"), true);
  assert.match(app.run("examHistoryPanel()"), /Weak-spot paper/);
  assert.equal(app.run("sanitizeExams(saved.exams)[0].focus"), true, "it survives export/import sanitising");
  app.run("startExam()");
  app.run("finishExam()");
  assert.equal(app.run("'focus' in saved.exams[1]"), false, "a normal paper carries no flag");
  assert.equal(app.run("previousAttempt(S.exam)"), null, "a normal paper is not compared with a weak-spot one");
});

/* ---------- redesign acceptance: five destinations, bounded sets, case wayfinding, settings ---------- */

test("the shell exposes five destinations and Study owns drill, recall, and the cheat sheet", () => {
  const app = load();
  assert.match(html, /data-mode="progress">Home/);
  assert.match(html, /data-mode="practice">Practice/);
  assert.match(html, /data-mode="exam">Exam/);
  assert.match(html, /data-mode="case"/);
  assert.match(html, /data-mode="study">Study/);
  assert.doesNotMatch(html, /class="navbtn" type="button" data-mode="drill"/);
  assert.doesNotMatch(html, /class="navbtn" type="button" data-mode="cheat"/);
  app.run("setMode('study')");
  assert.match(app.html(), /data-act="open-drill"/);
  assert.match(app.html(), /data-act="open-recall"/);
  assert.match(app.html(), /data-mode="cheat"/);
});

test("Practice starts a bounded 20-question set and All is an explicit choice", () => {
  const app = load();
  app.run("setMode('practice')");
  assert.equal(app.run("S.practice.queue.length"), 20);
  assert.match(app.html(), /Practice · question 1 of 20/);
  app.run("S.setSize = 'all'; buildPracticeSet()");
  assert.equal(app.run("S.practice.queue.length"), BANK);
});

test("a case study has a five-question navigator, answered states, and a visible score action", () => {
  const app = load();
  app.run("setMode('case')");
  let page = app.html();
  assert.match(page, /aria-label="Case questions"/);
  assert.equal((page.match(/data-act="case-jump"/g) || []).length, 5);
  assert.match(page, /data-act="score-case" disabled>Score case \(0\/5\)/);
  const qid = app.run("CASES[0].questions[0].id");
  app.run(`S.casePicks[CASES[0].id] = { '${qid}': [0] }; render()`);
  page = app.html();
  assert.match(page, /data-answered="true"/);
  assert.match(page, /Score case \(1\/5\)/);
});

test("settings change the theme and persist as a device preference", () => {
  const app = load();
  app.run("$('#prefTheme').listeners.change[0]({ target: { value: 'light' } })");
  assert.equal(app.run("prefs.theme"), "light");
  assert.equal(app.json("JSON.parse(localStorage.getItem('ai103.prefs.v1')).theme"), "light");
  assert.equal(app.run("document.documentElement.dataset.theme"), "light");
});

test("Study opens the recall and drill homes instead of a due-only dead end", () => {
  const app = load();
  app.run("setMode('study')");
  assert.match(app.html(), /data-act="open-drill"/);
  assert.match(app.html(), /data-act="open-recall"/);
  app.run("openRecallHome()");
  assert.equal(app.run("S.mode"), "recall");
  assert.match(app.html(), /Recall it from memory/);
  assert.match(app.html(), /Start recall/);
  app.run("S.recall = null; S.drill = null; setMode('drill')");
  assert.match(app.html(), /No answers tracked yet/);
  assert.match(app.html(), /Start 20 questions/);
});

test("a scored case shows the result and its actions above the scenario", () => {
  const app = load();
  app.run("setMode('case'); S.caseScored[CASES[0].id] = true; render()");
  const page = app.html();
  assert.match(page, /Case result/);
  assert.match(page, /data-act="retry-case"/);
  assert.match(page, /data-act="next-case"/);
  assert.ok(page.indexOf("Case result") < page.indexOf("Scenario and requirements"), "result actions sit above the scenario");
});

/* ---------- wrong-option notes ---------- */

test("validateWhy accepts a well-formed why and rejects each defect (R1, R2)", () => {
  const base = { id: "T-1", type: "single", options: ["a", "b", "c"], answer: [1] };
  assert.deepEqual(validateWhy({ ...base }), [], "no why is fine");
  assert.deepEqual(validateWhy({ ...base, why: ["no a", null, "no c"] }), []);
  assert.deepEqual(validateWhy({ ...base, type: "multi", answer: [0, 2], why: [null, "no b", null] }), []);
  const bad = (q, re) => assert.match(validateWhy(q).join("\n"), re);
  bad({ ...base, type: "order", answer: [0, 1, 2], why: ["x", "y", "z"] }, /single or multi/);
  bad({ ...base, type: "rows", why: ["x", null, "z"] }, /single or multi/);
  bad({ ...base, why: ["no a", null] }, /one entry per option/);
  bad({ ...base, why: "abc" }, /array/);
  bad({ ...base, why: [7, null, "no c"] }, /wrong option 1 needs a note/);
  bad({ ...base, why: ["no a", "b is right", "no c"] }, /correct option 2 must be null/);
  bad({ ...base, why: ["no a", null, null] }, /wrong option 3 needs a note/);
  bad({ ...base, why: ["  ", null, "no c"] }, /wrong option 1 needs a note/);
  bad({ ...base, why: ["x".repeat(221), null, "no c"] }, /over 220/);
  assert.deepEqual(validateWhy({ ...base, why: ["x".repeat(220), null, "no c"] }), [], "220 is allowed");
  assert.deepEqual(validateWhy({ id: "T-2", type: "single", why: ["x"] }), [], "a missing options key is left to the build's own check");
  bad({ ...base, why: ["two\nlines", null, "no c"] }, /one line/);
  bad({ ...base, options: ["a", "b", "a"], why: ["no a", null, "no a again"] }, /option texts must be unique/);
});

test("built notes line up with the built options: wrong options only (R3)", () => {
  const all = [...bank, ...JSON.parse(readFileSync(path.join(gen, "questions.json"), "utf8")).cases.flatMap(c => c.questions)];
  const withWhy = all.filter(q => q.why);
  assert.ok(withWhy.length >= 32, "the first batch is built");
  for (const q of withWhy) {
    assert.equal(q.why.length, q.options.length, q.id);
    q.options.forEach((_, i) => {
      if (q.answer.includes(i)) assert.equal(q.why[i], null, `${q.id} correct option ${i}`);
      else assert.ok(typeof q.why[i] === "string" && q.why[i].trim(), `${q.id} wrong option ${i}`);
    });
  }
  assert.ok(all.filter(q => !q.why).every(q => !("why" in q)), "questions without notes carry no key");
  // each built note is the source note for that option's text, so no shuffle swapped notes between options
  const sources = readdirSync(exam).filter(f => /^q-.*\.json$/.test(f))
    .flatMap(f => JSON.parse(readFileSync(path.join(exam, f), "utf8")));
  const src = new Map(sources.filter(q => q.why).map(q => [q.id, q]));
  for (const q of withWhy.filter(q => src.has(q.id))) {
    const s = src.get(q.id);
    q.options.forEach((t, i) => assert.equal(q.why[i], s.why[s.options.indexOf(t)], `${q.id} option ${i}`));
  }
});

test("review lists say why each wrong pick failed", () => {
  const app = load();
  const id = app.json("QUESTIONS.find(q => q.why && q.type === 'single').id");
  const q = `QUESTION_BY_ID.get(${JSON.stringify(id)})`;
  const wrong = app.json(`${q}.why.findIndex(n => n)`);
  const right = app.json(`${q}.answer[0]`);
  const note = app.json(`${q}.why[${wrong}]`);
  const html = app.run(`reviewDetails([{ q: ${q}, picked: [${wrong}] }])`);
  assert.ok(html.includes("Why not ") && html.includes(note.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;")), "the picked wrong option's note is shown");
  assert.doesNotMatch(app.run(`reviewDetails([{ q: ${q}, picked: [${right}] }])`), /Why not/, "a correct pick shows no note");
  assert.doesNotMatch(app.run(`reviewDetails([{ q: ${q}, picked: [] }])`), /Why not/, "an unanswered question shows no note");
  assert.doesNotMatch(app.run(`reviewDetails([{ q: { ...${q}, why: undefined }, picked: [${wrong}] }])`), /Why not/, "no notes, none shown");
  const multi = `{ id: 'X', type: 'multi', stem: 's', options: ['a','b','c','d'], answer: [0, 1], why: [null, null, '<b>&"', 'second'] }`;
  const two = app.run(`reviewDetails([{ q: ${multi}, picked: [0, 2, 3] }])`);
  assert.equal((two.match(/Why not /g) || []).length, 2, "one line per wrong pick, none for the right one");
  assert.ok(two.includes("Why not C: &lt;b&gt;&amp;&quot;") && two.includes("Why not D: second"), "letters match and notes are escaped");
});

test("wrong-pick notes reach the re-learn prompt and the mistakes export", () => {
  const app = load();
  const id = app.json("QUESTIONS.find(q => q.why && q.type === 'single').id");
  const q = `QUESTION_BY_ID.get(${JSON.stringify(id)})`;
  const wrong = app.json(`${q}.why.findIndex(n => n)`);
  const right = app.json(`${q}.answer[0]`);
  const note = app.json(`${q}.why[${wrong}]`);
  const prompt = app.run(`buildLearnPrompt(${q}, [${wrong}])`);
  assert.ok(prompt.includes("STUDY-PACK NOTE ON MY WRONG PICK") && prompt.includes(note), "the prompt carries the note");
  assert.ok(prompt.indexOf(note) > prompt.indexOf("OFFICIAL EXPLANATION") && prompt.indexOf(note) < prompt.indexOf("SOURCE:"), "after the explanation, before the source");
  assert.doesNotMatch(app.run(`buildLearnPrompt(${q}, [${right}])`), /STUDY-PACK NOTE/, "a right pick adds nothing");
  assert.doesNotMatch(app.run(`buildLearnPrompt(${q}, [])`), /STUDY-PACK NOTE/, "no pick adds nothing");
  app.run("download = (name, body) => { globalThis.__out = body; }");
  app.run(`recordAnswer(${JSON.stringify(id)}, [${wrong}], false); exportMistakes()`);
  assert.ok(app.run("globalThis.__out").includes(`**Why not ${String.fromCharCode(65 + wrong)}:** ${note}`), "the export carries the note");
  const multi = app.json("QUESTIONS.find(q => q.type === 'multi' && q.why && q.why.filter(n => n).length >= 2).id");
  const m = `QUESTION_BY_ID.get(${JSON.stringify(multi)})`;
  const two = app.json(`${m}.why.map((n, i) => n ? i : -1).filter(i => i >= 0).slice(0, 2)`);
  const mp = app.run(`buildLearnPrompt(${m}, ${JSON.stringify(two)})`);
  assert.match(mp, /STUDY-PACK NOTE ON MY WRONG PICKS /, "plural heading for two noted picks");
  assert.equal((mp.match(/^[A-Z]. .*$/gm) || []).filter(l => two.some(i => l.endsWith(app.json(`${m}.why[${i}]`)))).length, 2, "both notes listed");
});

test("notes render under wrong options only after feedback (R4)", () => {
  const app = load();
  const id = app.json("QUESTIONS.find(q => q.why && q.type === 'single').id");
  const q = `QUESTION_BY_ID.get(${JSON.stringify(id)})`;
  const right = app.json(`${q}.answer[0]`);
  const wrong = app.json(`${q}.why.findIndex(n => n)`);
  const before = app.run(`optionRows(${q}, [${wrong}], { feedback: false })`);
  assert.doesNotMatch(before, /opt-why/, "no notes before feedback");
  const after = app.run(`optionRows(${q}, [${wrong}], { feedback: true })`);
  const wrongCount = app.json(`${q}.options.length`) - 1;
  assert.equal((after.match(/class="opt-why"/g) || []).length, wrongCount, "one note per wrong option");
  const note = app.json(`${q}.why[${wrong}]`);
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const picked = after.split("</button>")[wrong];
  assert.match(picked, /Your answer/);
  assert.ok(picked.includes(`<span class="opt-why">${esc(note)}</span>`), "the picked option carries its note");
  assert.doesNotMatch(after.split("</button>")[right], /opt-why/, "the correct option has no note");

  assert.match(picked, /class="option incorrect"/, "the picked wrong option keeps its highlight");
  assert.match(picked, /<span class="opt-text">[^]*<span class="opt-why">[^<]*<\/span><\/span>/, "the note is the last child of the option text");
  const hostile = app.run(`optionRows({ ...${q}, why: ${q}.why.map(n => n && '<b>&"') }, [${wrong}], { feedback: true })`);
  assert.ok(hostile.includes('<span class="opt-why">&lt;b&gt;&amp;&quot;</span>'), "notes are escaped");

  assert.doesNotMatch(app.run(`optionRows({ ...${q}, why: undefined }, [0], { feedback: true })`), /opt-why/, "a question without notes renders none");
});

/* ---------- source-changed badge ---------- */

test("built questions carry sourceChanged exactly for the pages in page-changes.json (R3)", () => {
  const changes = JSON.parse(readFileSync(path.join(exam, "page-changes.json"), "utf8"));
  const all = [...bank, ...JSON.parse(readFileSync(path.join(gen, "questions.json"), "utf8")).cases.flatMap(c => c.questions)];
  for (const q of all) {
    if (changes[q.source]) assert.deepEqual(q.sourceChanged, changes[q.source], q.id);
    else assert.ok(!("sourceChanged" in q), q.id);
  }
});

test("sourceLink adds a re-check badge only when the source moved (R4)", () => {
  const app = load();
  const plain = app.run("sourceLink({ source: 'https://learn.microsoft.com/x' })");
  assert.equal(plain, '<a class="source" href="https://learn.microsoft.com/x" target="_blank" rel="noopener">Microsoft source ↗</a>');
  const moved = app.run("sourceLink({ source: 'https://learn.microsoft.com/x', sourceChanged: { was: '2026-01-01', now: '2026-02-02' } })");
  assert.ok(moved.startsWith(plain), "the link is unchanged");
  assert.match(moved, /<span class="badge warn source-changed" title="Microsoft Learn page updated 2026-01-01 → 2026-02-02 since the answer was verified">Source changed — re-check<\/span>/);
  const gone = app.run("sourceLink({ source: 'https://learn.microsoft.com/x', sourceChanged: { was: '2026-01-01', now: 'HTTP 404' } })");
  assert.match(gone, /title="Microsoft Learn page no longer found \(last updated 2026-01-01\)"/);
  const hashed = app.run("sourceLink({ source: 'https://learn.microsoft.com/x', sourceChanged: { kind: 'hash' } })");
  assert.match(hashed, /<span class="badge warn source-changed" title="Microsoft page text changed since the answer was verified">Source changed — re-check<\/span>/);
  assert.doesNotMatch(hashed, /undefined/);
  assert.equal(app.run("sourceLink({})"), "");
  const sites = html.match(/Microsoft source ↗<\/a>/g) || [];
  assert.equal(sites.length, 1, "one shared helper renders every source link");
});

test("Home shows the outline notice while DATA.outlineChanged is set, and drops it when it clears (R15)", () => {
  const app = load();
  const notice = "Exam outline changed — re-check the coverage list";
  assert.equal(app.run("DATA.outlineChanged"), undefined, "AI-103's payload has no outline flag");
  assert.ok(!app.run("progressView()").includes(notice));
  app.run("DATA.outlineChanged = { kind: 'hash' }");
  assert.ok(app.run("progressView()").includes(`<p class="status warn">${notice}</p>`));
  app.run("delete DATA.outlineChanged");
  assert.ok(!app.run("progressView()").includes(notice));
});

test("the build stamps sourceChanged from page-changes.json, on bank and case questions, and logs the count (R3, R5)", () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "ai103-build-"));
  try {
    cpSync(ROOT, tmp, { recursive: true, filter: p => !p.split(path.sep).includes(".git") });
    const built = JSON.parse(readFileSync(path.join(gen, "questions.json"), "utf8"));
    const bankSrc = built.questions[0].source, caseSrc = built.cases[0].questions[0].source;
    const list = { [bankSrc]: { was: "2026-01-01", now: "2026-02-02" }, [caseSrc]: { was: "2026-01-01", now: "HTTP 404" } };
    writeFileSync(path.join(tmp, "exams", "ai103", "page-changes.json"), JSON.stringify(list));
    const out = String(execFileSync(process.execPath, [path.join(tmp, "engine", "build-quiz.mjs")], { cwd: tmp, stdio: "pipe" }));
    const got = JSON.parse(readFileSync(path.join(tmp, "exams", "ai103", "generated", "questions.json"), "utf8"));
    const all = [...got.questions, ...got.cases.flatMap(c => c.questions)];
    const stamped = all.filter(q => q.sourceChanged);
    assert.ok(stamped.length >= 2);
    for (const q of all) {
      if (list[q.source]) assert.deepEqual(q.sourceChanged, list[q.source], q.id);
      else assert.ok(!("sourceChanged" in q), q.id);
    }
    assert.ok(out.includes(`${stamped.length} question(s) with a changed source page`), out);

    writeFileSync(path.join(tmp, "exams", "ai103", "page-changes.json"), "{ nope");
    assert.throws(() => execFileSync(process.execPath, [path.join(tmp, "engine", "build-quiz.mjs")], { cwd: tmp, stdio: "pipe" }), /page-changes\.json: invalid JSON/);
    writeFileSync(path.join(tmp, "exams", "ai103", "page-changes.json"), JSON.stringify({ x: {} }));
    assert.throws(() => execFileSync(process.execPath, [path.join(tmp, "engine", "build-quiz.mjs")], { cwd: tmp, stdio: "pipe" }), /expected \{ url: \{ was, now \} \}/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- open-book exam ---------- */

const LEARN = "https://learn.microsoft.com/en-us/search/?terms=";
/* An open-book exam on a clock we control; window.open is recorded instead of opening a tab. */
function openBookExam(app, answers = {}) {
  app.run("globalThis.__now = 1e12; Date.now = () => globalThis.__now; globalThis.opened = []; window.open = (...a) => { globalThis.opened.push(a); }");
  app.run("S.openBook = true");
  startExamWith(app, answers);
}
function lookupAt(app, i, terms) {
  app.run(`S.exam.idx = ${i}; render(); document.querySelector('#lookupTerms').value = ${JSON.stringify(terms)};
    for (const fn of document.querySelector('#app').listeners.submit) fn({ target: { matches: s => s === '[data-lookup-form]' }, preventDefault(){} });`);
}
const qid = (app, i) => app.run(`S.exam.queue[${i}].id`);

test("open book R1: the toggle starts an open-book exam, also from the results page; off, the exam is closed-book", async () => {
  const app = load();
  app.run("S.mode = 'exam'; render()");
  assert.match(app.html(), /data-act="open-book" aria-pressed="false"/);
  await app.click({ act: "open-book" });
  assert.equal(app.run("S.openBook"), true);
  assert.match(app.html(), /data-act="open-book" aria-pressed="true"/);
  assert.match(app.html(), /Start new exam \(open book\)/);
  assert.match(app.html(), /Start weak-spot exam \(open book\)/);
  await app.click({ act: "start-exam" });
  assert.equal(app.run("S.exam.openBook"), true);
  app.run("finishExam()");
  assert.match(app.html(), /New exam \(open book\)/);
  assert.match(app.html(), /data-act="open-book" aria-pressed="true"/, "the results page has the toggle too");
  await app.click({ act: "open-book" });
  assert.doesNotMatch(app.html(), /New exam \(open book\)/);
  app.run("startExam()");
  assert.equal(app.run("S.exam.openBook"), undefined);
  assert.equal(app.run("'lookups' in S.exam || 'away' in S.exam || 'awayFrom' in S.exam"), false);
});

test("open book R2: the lookup form shows only in open book, searches the typed words and never shows the source", () => {
  const closed = load();
  startExamWith(closed);
  assert.doesNotMatch(closed.html(), /data-lookup-form|lookupTerms/);
  assert.ok(!closed.html().includes(closed.run("S.exam.queue[0].source")));

  const app = load();
  openBookExam(app);
  assert.match(app.html(), /<form[^>]*data-lookup-form/);
  assert.match(app.html(), /id="lookupTerms"[^>]*maxlength="200"/);
  assert.match(app.html(), /Search Microsoft Learn/);
  assert.match(app.html(), /badge[^"]*">Open book</);
  assert.ok(!app.html().includes(app.run("S.exam.queue[0].source")), "the question's own source never shows");

  lookupAt(app, 0, "  content filter & severity  ");
  const opened = app.json("opened");
  assert.equal(opened.length, 1);
  assert.equal(opened[0][0], LEARN + encodeURIComponent("content filter & severity"));
  assert.equal(opened[0][1], "_blank");
  assert.match(opened[0][2], /noopener/);

  lookupAt(app, 0, "   ");
  assert.equal(app.json("opened").length, 1, "empty terms open nothing");
  assert.equal(app.run("S.status"), "Type what to search for");

  // typing a digit in the search box never picks an option
  const pick = `S.exam.picks[${JSON.stringify(qid(app, 0))}] || []`;
  const before = app.json(pick);
  app.key("1", { tagName: "INPUT" });
  assert.deepEqual(app.json(pick), before);
});

test("open book R3: each lookup appends its terms; before is the pick at the first lookup", () => {
  const app = load();
  openBookExam(app, { 1: "wrong" });
  const a = qid(app, 0), b = qid(app, 1);
  lookupAt(app, 0, "first");
  app.run(`S.exam.picks[${JSON.stringify(a)}] = S.exam.queue[0].answer.slice()`);
  lookupAt(app, 0, "first");
  lookupAt(app, 1, "other");
  const l = app.json("S.exam.lookups");
  assert.deepEqual(l[a], { terms: ["first", "first"], before: [] });
  assert.deepEqual(l[b].before, app.json(`S.exam.picks[${JSON.stringify(b)}]`));
  assert.deepEqual(l[b].terms, ["other"]);
});

test("open book R4: time away counts per question from blur or hidden to focus or visible, cut at the deadline", () => {
  const app = load();
  openBookExam(app);
  const away = `S.exam.away[${JSON.stringify(qid(app, 0))}]`;
  app.winFire("blur");
  app.run("globalThis.__now += 30000");
  app.winFire("blur");                       // already away: ignored
  app.run("globalThis.__now += 10000");
  app.winFire("focus");
  assert.equal(app.run(away), 40);
  assert.equal(app.run("S.exam.awayFrom"), 0);

  app.run("document.hidden = true"); app.fire("visibilitychange");
  app.run("globalThis.__now += 5000");
  app.run("document.hidden = false"); app.fire("visibilitychange");
  assert.equal(app.run(away), 45);

  app.run("S.exam.endsAt = globalThis.__now + 2000");
  app.winFire("blur");
  app.run("globalThis.__now += 60000; finishExam({ expired: true })");
  assert.equal(app.run(away), 47, "cut at endsAt");

  const closed = load();
  startExamWith(closed);
  closed.winFire("blur"); closed.winFire("focus");
  assert.equal(closed.run("'away' in S.exam || 'awayFrom' in S.exam"), false);
});

test("open book R5: the snapshot keeps open-book fields, drops damaged ones, and old snapshots restore closed-book", () => {
  const app = load();
  openBookExam(app, { 0: "wrong" });
  const a = qid(app, 0), b = qid(app, 1);
  lookupAt(app, 0, "x");
  app.winFire("blur"); app.run("globalThis.__now += 3000"); app.winFire("focus");
  const back = app.json("loadExamSnapshot()");
  assert.equal(back.openBook, true);
  assert.deepEqual(back.lookups, app.json("S.exam.lookups"));
  assert.deepEqual(back.away, { [a]: 3 });

  const p = JSON.parse(app.store.get("ai103.exam.v1"));
  p.lookups = { nope: { terms: ["x"], before: [] }, [a]: { terms: [1, "y".repeat(300), "ok"], before: [99] }, [b]: { terms: [5] } };
  p.away = { [a]: -5, [b]: "abc", nope: 4 };
  p.awayFrom = "soon"; p.awayQ = "nope";
  const bad = app.json(`loadExamSnapshot(${JSON.stringify(JSON.stringify(p))})`);
  assert.deepEqual(bad.lookups, { [a]: { terms: ["y".repeat(200), "ok"], before: [] } });
  assert.deepEqual(bad.away, { [a]: 0 });
  assert.equal(bad.awayFrom, 0);
  assert.equal(bad.awayQ, null);

  delete p.openBook;
  const old = app.json(`loadExamSnapshot(${JSON.stringify(JSON.stringify(p))})`);
  assert.equal(old.openBook, undefined);
  assert.equal(old.lookups, undefined);
});

test("open book R5: boot ends a restored away period, so closed-app time counts as away", () => {
  const app = load();
  openBookExam(app);
  app.winFire("blur");
  const p = JSON.parse(app.store.get("ai103.exam.v1"));
  const now = Date.now();
  p.endsAt = now + 3600000; p.awayFrom = now - 60000;
  const again = load({ "ai103.exam.v1": JSON.stringify(p) });
  assert.equal(again.run("S.exam.awayFrom"), 0);
  const secs = again.run(`S.exam.away[${JSON.stringify(p.awayQ)}]`);
  assert.ok(secs >= 59 && secs < 70, String(secs));
});

test("open book R5: a visible tab that adopts another tab's away period ends it", () => {
  const app = load();
  openBookExam(app);
  const other = load();
  openBookExam(other);
  // the other tab went away on its question; this tab, visible, adopts that snapshot
  other.winFire("blur");
  const raw = other.store.get("ai103.exam.v1");
  app.run(`globalThis.__now += 4000`);
  app.winFire("storage", { key: "ai103.exam.v1", newValue: raw });
  assert.equal(app.run("S.exam.awayFrom"), 0);
  assert.equal(app.run(`S.exam.away[${JSON.stringify(JSON.parse(raw).awayQ)}]`), 4);
});

test("open book R6: answers are recorded only on finish, looked-up ones as guesses; abandon records nothing", async () => {
  const app = load();
  openBookExam(app, { 0: "right", 1: "right", 2: "wrong", 3: "right" });
  app.run("advanceExam(); advanceExam()");
  assert.deepEqual(app.json("saved.questions"), {}, "nothing recorded while the exam runs");
  lookupAt(app, 1, "learn");
  app.run(`S.exam.away[${JSON.stringify(qid(app, 3))}] = 12`);
  const ids = [0, 1, 2, 3, 4].map(i => qid(app, i));
  app.run("finishExam()");
  const r = app.json("saved.questions");
  assert.equal(r[ids[0]].attempts, 1);
  assert.equal(r[ids[0]].lastGuessed, false);
  assert.equal(r[ids[1]].lastGuessed, true, "a lookup makes a right answer a guess");
  assert.ok(r[ids[1]].box <= 1);
  assert.equal(r[ids[2]].lastCorrect, false);
  assert.equal(r[ids[3]].lastGuessed, true, "10 s or more away makes it a guess");
  assert.equal(r[ids[4]], undefined, "unanswered is not recorded");

  const quit = load();
  openBookExam(quit, { 0: "right" });
  quit.run("advanceExam(); ask = async () => true");
  await quit.run("abandonExam()");
  assert.deepEqual(quit.json("saved.questions"), {});
});

test("open book R7: the Lookups panel puts every looked-up question in one outcome and lists it", () => {
  const app = load();
  openBookExam(app);
  const set = (i, kind) => app.run(`(() => { const q = S.exam.queue[${i}], k = ${JSON.stringify(kind)};
    S.exam.picks[q.id] = k === 'right' ? q.answer.slice() : k === 'wrong' ? [(q.answer[0] + 1) % q.options.length]
      : k === 'wrong2' ? [(q.answer[0] + 2) % q.options.length] : []; })()`);
  lookupAt(app, 0, "a"); set(0, "right");                    // unanswered -> right
  set(1, "wrong"); lookupAt(app, 1, "b"); lookupAt(app, 1, "c"); set(1, "right");   // wrong -> right
  set(2, "right"); lookupAt(app, 2, "d"); set(2, "wrong");   // right -> wrong
  set(3, "wrong"); lookupAt(app, 3, "e");                    // unchanged
  set(4, "wrong"); lookupAt(app, 4, "f"); set(4, "wrong2");  // wrong -> other wrong
  set(6, "wrong"); lookupAt(app, 6, "g"); set(6, "none");    // cleared
  lookupAt(app, 7, "h");                                     // unanswered both times: unchanged
  app.run(`S.exam.away[${JSON.stringify(qid(app, 5))}] = 74.6`);
  app.run("finishExam()");
  const h = app.html();
  assert.match(h, /<h2[^>]*>Lookups<\/h2>/);
  assert.match(h, /8 searches on 7 questions · 1 min 15 s away/);
  assert.match(h, /Answered after searching: 1 \(1 right\)/);
  assert.match(h, /Changed after a lookup: 4 \(wrong → right 1 · right → wrong 1 · wrong → other wrong 1 · cleared 1\)/);
  assert.match(h, /Unchanged: 2/);
  assert.match(h, /b · c/);
  assert.match(h, /No search/);
  assert.match(h, /Not answered → [A-Z] ✓/);
  assert.match(h, /Answer unchanged/);

  const tidy = load();
  openBookExam(tidy);
  lookupAt(tidy, 0, "a");
  tidy.run("finishExam()");
  assert.doesNotMatch(tidy.html(), /cleared/, "a zero cleared count is not shown");

  const closed = load();
  startExamWith(closed);
  closed.run("finishExam()");
  assert.doesNotMatch(closed.html(), />Lookups</);
});

test("open book R8: history keeps openBook, compares like with like, and leaves it out of Best, trend and weakest domains", () => {
  const app = load();
  const kept = app.json("sanitizeExams([{ at: 1, total: 2, correct: 1, openBook: true }, { at: 2, total: 2, correct: 1, openBook: 'yes' }])");
  assert.equal(kept[0].openBook, true);
  assert.equal("openBook" in kept[1], false);

  const dom = app.run("DOMAINS[0].id"), dom2 = app.run("DOMAINS[1].id");
  app.run(`saved.exams = [
    { at: 1000, total: 51, correct: 40, answered: 51, domains: { ${dom}: [1, 2] }, missed: [], expiredAway: false },
    { at: 2000, total: 51, correct: 50, answered: 51, domains: { ${dom2}: [1, 2] }, missed: [], expiredAway: false, openBook: true }
  ]`);
  assert.match(app.run("weakestDomains(1).basis"), new RegExp(app.run("todayKey(new Date(1000))")));
  app.run("S.mode = 'exam'; render()");
  assert.match(app.html(), /2 attempts · Best 78% · Latest 78%/);
  assert.match(app.html(), /badge[^"]*">Open book</);

  app.run("saved.exams = [saved.exams[1], { ...saved.exams[1], at: 3000 }]; render()");
  assert.doesNotMatch(app.html(), / · Best |Infinity|<svg viewBox="0 0 320/);

  openBookExam(app, { 0: "right" });
  app.run("finishExam()");
  assert.equal(app.run("previousAttempt(S.exam).at"), 3000, "open book compares with open book");

  const closed = load();
  closed.run(`saved.exams = [{ at: 1000, total: 51, correct: 40, answered: 51, domains: { ${dom}: [1, 2] }, missed: [], expiredAway: false },
    { at: 2000, total: 51, correct: 50, answered: 51, domains: { ${dom}: [1, 2] }, missed: [], expiredAway: false, openBook: true }]`);
  startExamWith(closed, { 0: "right" });
  closed.run("finishExam()");
  assert.equal(closed.run("previousAttempt(S.exam).at"), 1000);
});

test("open book review fix: a tab whose snapshot another tab already cleared does not record the answers again", () => {
  const app = load();
  openBookExam(app, { 0: "right", 1: "wrong" });
  app.run("localStorage.removeItem(KEY_EXAM)");   // the other tab finished first
  app.run("finishExam()");
  assert.deepEqual(app.json("saved.questions"), {});
});

test("open book review fix: finishing saves progress once, not once per answer", () => {
  const app = load();
  openBookExam(app, { 0: "right", 1: "wrong", 2: "right" });
  app.run("globalThis.saves = 0; { const real = saveProgress; saveProgress = function(){ globalThis.saves++; return real.apply(this, arguments); }; }");
  app.run("finishExam()");
  assert.equal(app.run("globalThis.saves"), 1);
  assert.equal(Object.keys(app.json("saved.questions")).length, 3);
});

test("open book review fix: the empty-search hint is announced and cleared on the next question", () => {
  const app = load();
  openBookExam(app);
  app.run("globalThis.said = []; { const real = announce; announce = m => { globalThis.said.push(m); return real(m); }; }");
  lookupAt(app, 0, " ");
  assert.ok(app.json("said").includes("Type what to search for"));
  app.run("advanceExam()");
  assert.equal(app.run("S.status"), "");
});

test("open book review fix: away time under a second per question still shows in the total", () => {
  const app = load();
  openBookExam(app);
  app.run("[0, 1, 2].forEach(i => { S.exam.away[S.exam.queue[i].id] = 0.4; }); finishExam()");
  assert.doesNotMatch(app.html(), /No searches and no time away/);
  assert.match(app.html(), /0 searches on 0 questions · 1 s away/);
});

test("open book review fix: the search label names only the input", () => {
  const app = load();
  openBookExam(app);
  assert.match(app.html(), /<label[^>]*for="lookupTerms"[^>]*>Search Microsoft Learn<\/label>/);
});

test("shortcuts overlay: ? opens it from every mode, never inside a text box, a modal or with a modifier", () => {
  const opts = {};
  const app = load({}, opts);
  let opened = 0;
  app.run("$('#keysDlg')").showModal = () => { opened++; };
  for (const mode of ["progress", "practice", "recall", "study"]) {
    app.run(`S.mode = ${JSON.stringify(mode)}`);
    assert.equal(app.key("?"), true, mode);
  }
  app.run("S.mode = 'practice'; startExam(); S.mode = 'exam'");
  assert.equal(app.key("?"), true, "exam");
  assert.equal(opened, 5);
  app.key("?", { tagName: "INPUT" });
  app.key("?", { tagName: "TEXTAREA" });
  app.key("?", null, { ctrlKey: true });
  opts.dialogOpen = true;
  app.key("?");
  assert.equal(opened, 5, "a text box, a modifier or an open modal keeps its own ?");
});

test("shortcuts overlay: every row of the table is in the page, with Enter split by what it does", () => {
  for (const row of [/Recall cards<\/th><td><kbd>Space<\/kbd> \/ <kbd>Enter<\/kbd>/, /Study chapter list<\/th><td><kbd>\/<\/kbd>/, /Exam<\/th><td><kbd>Enter<\/kbd><\/td><td>next question/, /Practice, Drill<\/th><td><kbd>G<\/kbd>/, /id="keysBtn"/, /data-close-keys/]) {
    assert.match(html, row);
  }
});

/* ---------- study streak ---------- */

const setActivity = (app, offsets) => app.run(`saved.activity = {}; for (const [d, n] of ${JSON.stringify(offsets)}) saved.activity[dayStep(todayKey(), d)] = n`);

test("streak: a question and a recall card each add to today's count", () => {
  const app = load();
  const qid = bank[0].id;
  app.run(`recordAnswer(${JSON.stringify(qid)}, [0], true)`);
  app.run(`recordCard(CARDS[0].id, true)`);
  assert.equal(app.json("saved.activity")[app.run("todayKey()")], 2);
});

test("streak: counts consecutive days, stays alive while today is empty, and breaks on a gap", () => {
  const app = load();
  setActivity(app, [[0, 3], [-1, 1], [-2, 4]]);
  assert.equal(app.json("activityStats()").streak, 3);
  setActivity(app, [[-1, 1], [-2, 4]]);
  assert.equal(app.json("activityStats()").streak, 2, "today is still open, so yesterday's streak is alive");
  setActivity(app, [[-2, 4], [-3, 1]]);
  const st = app.json("activityStats()");
  assert.equal(st.streak, 0, "a whole empty day breaks it");
  assert.equal(st.best, 2);
});

test("streak: best streak spans the older run, and the calendar is Monday-first, 84 cells ending this Sunday", () => {
  const app = load();
  const at = (y, m, d) => `activityStats(new Date(${y}, ${m}, ${d}, 12))`;
  // 2026-11-04 is a Wednesday; the week runs to Sunday 11-08.
  app.run("saved.activity = { '2026-11-04': 1, '2026-10-25': 1, '2026-10-26': 1, '2026-10-27': 1, '2026-10-28': 1, '2026-11-05': 9, '2026-11-06': 9 }");
  const st = app.json(at(2026, 10, 4));
  assert.equal(st.best, 4);
  assert.equal(st.streak, 1);
  assert.equal(st.cells.length, 84);
  assert.equal(st.cells[0].key, "2026-08-17", "twelve weeks back, a Monday");
  assert.equal(st.cells[83].key, "2026-11-08", "this week's Sunday is the last cell");
  assert.equal(st.cells[79].key, "2026-11-04", "Wednesday is the third row of the last column");
  assert.equal(st.cells.filter(c => c.future).length, 4);
  assert.equal(st.cells.filter(c => c.future).every(c => c.n === 0), true, "days after today never count");
  assert.equal(st.total, 5);
  // On a Monday the week has six future days; on a Sunday none.
  assert.equal(app.json(at(2026, 10, 9)).cells[83].key, "2026-11-15");
  assert.equal(app.json(at(2026, 10, 8)).cells[83].key, "2026-11-08");
  assert.equal(app.json(at(2026, 10, 8)).cells.filter(c => c.future).length, 0);
});

test("streak: runs across a month and a year boundary", () => {
  const app = load();
  app.run("saved.activity = { '2025-12-30': 1, '2025-12-31': 2, '2026-01-01': 1, '2026-01-02': 1 }");
  const st = app.json("activityStats(new Date(2026, 0, 2, 12))");
  assert.equal(st.streak, 4);
  assert.equal(st.best, 4);
});

test("streak: sanitising drops bad dates and counts, caps the length, and merge keeps the larger day", () => {
  const app = load();
  const clean = app.json(`sanitizeActivity({ '2026-02-30': 4, 'x': 2, '2026-01-05': 0, '2026-01-06': 'a', '2026-01-07': 2.9, '2026-01-08': 1e9 })`);
  assert.deepEqual(clean, { "2026-01-07": 2, "2026-01-08": 99999 });
  assert.equal(app.run(`Object.keys(sanitizeActivity(Object.fromEntries(Array.from({length: 500}, (_, i) => [dayStep('2026-01-01', i), 1])))).length`), 400);
  const merged = app.json(`mergeProgress({ ...saved, activity: { '2026-01-07': 5, '2026-01-08': 1 } }, { ...saved, activity: { '2026-01-07': 3, '2026-01-09': 2 } }).activity`);
  assert.deepEqual(merged, { "2026-01-07": 5, "2026-01-08": 1, "2026-01-09": 2 });
});

test("streak: the Progress page shows the panel, and export and import keep the log", () => {
  const app = load();
  setActivity(app, [[0, 2], [-1, 1]]);
  app.run("render()");
  assert.match(app.html(), /Study streak<\/h3>\s*<span class="badge good">2 days<\/span>/);
  const round = app.json("sanitizeProgress(JSON.parse(JSON.stringify(saved))).activity");
  assert.equal(Object.keys(round).length, 2);
});

test("streak: scoring a case study counts every answered question", () => {
  const app = load();
  app.run("saved.activity = {}; recordCase(CASES[0].id, 2, 3)");
  assert.equal(app.json("saved.activity")[app.run("todayKey()")], 3);
});

test("streak: merge import and cloud pull keep the log", () => {
  const app = load();
  app.run("saved.activity = { '2026-01-07': 5 }");
  const merged = app.json("(() => { const m = mergeProgress(saved, sanitizeProgress({ v: 1, questions: {}, activity: { '2026-01-08': 2 } })); return m.activity; })()");
  assert.deepEqual(merged, { "2026-01-07": 5, "2026-01-08": 2 });
});

/* ---------- study-coach prompt ---------- */

test("coach prompt and the new-exam dialog state the real paper size without literal placeholders", async () => {
  const app = load();
  const text = app.run("buildCoachPrompt()");
  assert.match(text, /has 56 questions in 100 minutes/);
  assert.match(text, /question count is not published/);
  assert.doesNotMatch(text, /\$\{/);

  app.run("ask = async o => { globalThis.__ask = o; return false; }");
  await app.click({ act: "new-exam" });
  assert.match(app.run("globalThis.__ask.text"), /fresh 56-question draw with a new 100-minute clock/);
});

test("coach prompt: a fresh start says what is unknown and asks for a plan", () => {
  const app = load();
  const text = app.run("buildCoachPrompt()");
  assert.match(text, /Exam date: not set/);
  assert.match(text, /Recent full exam scores \(oldest first\): none yet/);
  assert.match(text, /- not enough answers yet/);
  assert.match(text, /next 14 days, since I have not set an exam date/);
  assert.match(text, /Questions seen: 0 of /);
  assert.doesNotMatch(text, /NaN|undefined|null/);
});

test("coach prompt: carries the exam date, scores, weak skills and trouble spots from real progress", () => {
  const app = load();
  const q = bank[0];
  app.run(`saved.plan.examDate = dayStep(todayKey(), 10)`);
  app.run(`recordAnswer(${JSON.stringify(q.id)}, [], false, false); recordAnswer(${JSON.stringify(q.id)}, [], false, false)`);
  app.run(`saved.exams = [{ at: 1, correct: 36, total: 51, answered: 51, domains: {}, missed: [] }, { at: 2, correct: 20, total: 51, answered: 51, domains: {}, missed: [], openBook: true }]`);
  const text = app.run("buildCoachPrompt()");
  assert.match(text, /\(10 days away\)/);
  assert.match(text, /scores \(oldest first\): 71%\n/, "open-book papers never steer the advice");
  assert.ok(text.includes(`- ${q.skill} (`), "the missed skill is listed");
  assert.ok(text.includes(`- ${q.id} · ${q.skill}: missed 2 of 2`), "and the trouble spot");
  assert.match(text, /Confident misses \(answered wrong without marking a guess\): 1/);
  assert.doesNotMatch(text, /next 14 days/);
  assert.doesNotMatch(text, /NaN|undefined|null/);
});

test("coach prompt: a passed exam date asks for a new one instead of a plan to a day that is gone", () => {
  const app = load();
  app.run("saved.plan.examDate = dayStep(todayKey(), -1)");
  const text = app.run("buildCoachPrompt()");
  assert.match(text, /\(already passed\)/);
  assert.match(text, /next 14 days, since my exam date has passed/);
  app.run("saved.plan.examDate = todayKey()");
  assert.match(app.run("buildCoachPrompt()"), /\(today\)[\s\S]*plan until the exam date/);
});

test("coach prompt: the Progress button copies it, and falls back to the dialog when the clipboard is blocked", async () => {
  const app = load();
  assert.match(app.html(), /data-act="copy-coach"/);
  let shown = 0;
  app.run("$('#copyDlg')").showModal = () => { shown++; };
  await app.click({ act: "copy-coach" });   // no clipboard in the harness, so the fallback dialog opens
  assert.equal(shown, 1);
  assert.match(app.run("$('#copyText').value"), /AI-103 exam/);
});

test("coach prompt: the label returns to the original after two quick clicks, and the streak window counts only elapsed days", async () => {
  const app = load();
  const el = { dataset: {}, textContent: "Copy study-coach prompt" };
  app.run("globalThis.flashCopied = flashCopied");
  app.run("(el => { flashCopied(el, 'Copied'); flashCopied(el, 'Copied'); globalThis.el = el; })").call(null, el);
  assert.equal(el.textContent, "Copied");
  assert.equal(el.dataset.label, "Copy study-coach prompt", "the second click keeps the first label, not 'Copied'");
  const text = app.run("buildCoachPrompt()");
  assert.match(text, /active on 0 of the last (7[8-9]|8[0-4]) days/);
});

/* ---------- Anki export of the cheat sheet ---------- */

test("cards csv: Anki headers, one quoted row per card, marks stripped, tags without spaces", () => {
  const app = load();
  const csv = app.run("cardsCsv([{ front: 'say \"hi\", **now**', back: '`code` & more', section: CARD_SECTIONS[0].id }])");
  const lines = csv.split("\r\n");
  assert.deepEqual(lines.slice(0, 4), ["#separator:comma", "#html:false", "#tags column:3", "Front,Back,Tags"]);
  const tag = app.json("CARD_SECTIONS[0].label").replace(/\s+/g, "_");
  assert.equal(lines[4], `"say ""hi"", now","code & more","${tag}"`);
  assert.equal(lines[5], "", "ends with a line break");
  const all = app.run("cardsCsv(cheatCards())").split("\r\n");
  assert.equal(all.length, 4 + CARD_COUNT + 1);
});

test("cards csv: the export button sends exactly the rows the filters show", async () => {
  const app = load();
  app.run("globalThis.dl = null; download = (n, t, ty) => { globalThis.dl = { n, t, ty }; }; S.mode = 'cheat'; S.cheatSection = CARD_SECTIONS[1].id; render()");
  assert.match(app.html(), /Export these \d+ rows \(\.csv for Anki\)/);
  app.run("globalThis.focusAtRender = null; { const real = render; render = function(){ globalThis.focusAtRender = pendingFocus; return real.apply(this, arguments); }; }");
  await app.click({ act: "export-cards" });
  assert.equal(app.run("globalThis.focusAtRender"), '[data-act="export-cards"]', "focus returns to the button after the re-render");
  const dl = app.json("globalThis.dl");
  assert.match(dl.n, /^ai103-cards-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.equal(dl.ty, "text/csv");
  assert.ok(dl.t.startsWith("#separator:comma"), "no BOM: Anki must see the directive on the first line");
  assert.equal(dl.t.split("\r\n").length, 4 + app.json("CARD_SECTIONS[1].count") + 1);
  assert.match(app.run("S.status"), /cards? exported for Anki/);
});

test("cards csv: no matching rows means no export button and no download", async () => {
  const app = load();
  app.run("globalThis.dl = null; download = () => { globalThis.dl = 1; }; S.mode = 'cheat'; S.cheatSearch = 'zzzz-no-such-row'; render()");
  assert.doesNotMatch(app.html(), /export-cards/);
  await app.click({ act: "export-cards" });
  assert.equal(app.run("globalThis.dl"), null);
});

test("cards csv: the search filter limits the export too", async () => {
  const app = load();
  app.run("globalThis.dl = null; download = (n, t, ty) => { globalThis.dl = { n, t, ty }; }; S.mode = 'cheat'; S.cheatSearch = CARDS[0].front.slice(0, 12); render()");
  const shown = app.json("cheatCards().length");
  assert.ok(shown >= 1 && shown < CARD_COUNT);
  await app.click({ act: "export-cards" });
  assert.equal(app.json("globalThis.dl").t.split("\r\n").length, 4 + shown + 1);
});

/* ---------- readiness trend ---------- */

test("trend: each answer stores today's readiness after the record is final, and the last answer of the day wins", () => {
  const app = load();
  const a = bank.find(q => q.type === "single").id;
  // Readiness stubbed as 10 x the question's box, so a value read before the box update would differ.
  app.run(`weightedReadiness = () => ({ solid: (saved.questions[${JSON.stringify(a)}] || { box: 0 }).box * 10 })`);
  const today = app.run("todayKey()");
  app.run(`recordAnswer(${JSON.stringify(a)}, [0], true)`);
  assert.equal(app.json("saved.trend")[today], 10);
  app.run(`recordAnswer(${JSON.stringify(a)}, [0], true)`);
  assert.equal(app.json("saved.trend")[today], 20);
  app.run(`recordAnswer(${JSON.stringify(a)}, [0], false)`);
  assert.equal(app.json("saved.trend")[today], 0, "a miss resets the box, and the day keeps the last value, not the day's best");
  assert.equal(Object.keys(app.json("saved.trend")).length, 1);
});

test("trend: today's chart point is live, so a reset or merge cannot leave it stale", () => {
  const app = load();
  const today = app.run("todayKey()");
  app.run(`saved.trend = { [dayStep(todayKey(), -2)]: 30, [todayKey()]: 99 }`);
  assert.equal(app.json("trendPoints()").find(p => p.key === today).pct, app.run("weightedReadiness().solid"));
  assert.equal(app.json("trendPoints()")[0].pct, 30, "earlier days keep their stored value");
});

test("trend: Reset all progress clears the log", () => {
  const app = load();
  app.run("saved.trend = { '2026-01-07': 5 }; saved.activity = { '2026-01-07': 2 }; resetAllProgress()");
  assert.deepEqual(app.json("saved.trend"), {});
  assert.deepEqual(app.json("saved.activity"), {});
});

test("trend: sanitising drops bad dates and values, and merge keeps the larger day", () => {
  const app = load();
  assert.deepEqual(app.json("sanitizeTrend({ '2026-02-30': 4, x: 2, '2026-01-05': -1, '2026-01-06': 101, '2026-01-07': 42.4, '2026-01-08': 'a', '2026-01-09': 0 })"), { "2026-01-07": 42, "2026-01-09": 0 });
  assert.equal(app.run("Object.keys(sanitizeTrend(Object.fromEntries(Array.from({length: 500}, (_, i) => [dayStep('2026-01-01', i), 5])))).length"), 400);
  assert.deepEqual(app.json("mergeProgress({ ...saved, trend: { '2026-01-07': 5, '2026-01-08': 1 } }, { ...saved, trend: { '2026-01-07': 3, '2026-01-09': 0 } }).trend"), { "2026-01-07": 5, "2026-01-08": 1, "2026-01-09": 0 });
});

test("trend: points cover the last 30 days only, positioned by date; the chart needs two days", () => {
  const app = load();
  app.run("saved.trend = { '2026-10-01': 10, '2026-10-07': 20, '2026-11-04': 40, '2026-11-05': 50, '2026-11-06': 99 }");
  const pts = app.json("trendPoints(new Date(2026, 10, 5, 12))");
  assert.deepEqual(pts.map(p => [p.key, p.pct, p.i]), [["2026-10-07", 20, 0], ["2026-11-04", 40, 28], ["2026-11-05", app.run("weightedReadiness().solid"), 29]], "today is live; the window is the 30 days ending today: 10-01 is before it, a future 11-06 after it");
});

test("trend: the Progress page shows the change with numbers, and a hint until there are two days", () => {
  const app = load();
  app.run("saved.trend = {}; render()");
  assert.match(app.html(), /appears once you have answered on two different days/);
  app.run("{ const real = weightedReadiness; weightedReadiness = () => ({ ...real(), solid: 45 }); }");   // today's point is the live value
  app.run("saved.trend = { [dayStep(todayKey(), -3)]: 30, [todayKey()]: 1 }; render()");
  assert.match(app.html(), /Trend:<\/strong> 30% on \d{4}-\d{2}-\d{2} to 45% on \d{4}-\d{2}-\d{2} \(\+15 points\)/);
  assert.match(app.html(), /<svg[^>]*aria-label="Readiness over the last 30 days: 30%/);
  app.run("saved.trend = { [dayStep(todayKey(), -3)]: 60, [todayKey()]: 1 }; render()");
  assert.match(app.html(), /\(−15 points\)/);   // 60 to the live 45
});

/* ---------- daily goal ---------- */

test("goal: sanitising keeps whole numbers 1-500 and turns everything else into no goal", () => {
  const app = load();
  assert.deepEqual(app.json("[25, '30', 0, -3, 501, 7.9, 'a', null, undefined, NaN].map(sanitizeGoal)"), [25, 30, 0, 0, 0, 7, 0, 0, 0, 0]);
  assert.equal(app.run("sanitizeProgress({ v: 1, questions: {}, goal: 40 }).goal"), 40);
  assert.equal(app.run("sanitizeProgress({ v: 1, questions: {} }).goal"), 0, "an older file has no goal");
});

test("goal: merge prefers the incoming goal, falls back to this device's, and reset clears it", () => {
  const app = load();
  assert.equal(app.run("mergeProgress({ ...saved, goal: 20 }, { ...saved, goal: 50 }).goal"), 50);
  assert.equal(app.run("mergeProgress({ ...saved, goal: 20 }, { ...saved, goal: 0 }).goal"), 20);
  app.run("saved.goal = 20; resetAllProgress()");
  assert.equal(app.run("saved.goal"), 0);
});

test("goal: the select saves the choice, and the panel counts today's answers against it", async () => {
  const app = load();
  app.run("saved.activity = { [todayKey()]: 4 }; render()");
  assert.match(app.html(), /Answered today<\/span><b>4<\/b>/);
  for (const fn of app.run("document.querySelector('#app')").listeners.change ?? []) await fn({ target: { id: "dailyGoal", value: "10", dataset: {} } });
  assert.equal(app.run("saved.goal"), 10);
  assert.match(app.html(), /<b>4 of 10<\/b>/);
  assert.match(app.html(), /role="progressbar" aria-label="Today's goal" aria-valuemin="0" aria-valuemax="10" aria-valuenow="4"><span style="width:40%"/);
  app.run("saved.activity = { [todayKey()]: 12 }; render()");
  assert.match(app.html(), /<b>12 of 10 ✓<\/b>/);
  assert.match(app.html(), /aria-valuenow="10"><span style="width:100%"/, "the bar stops at the goal");
  app.run("saved.goal = 25; render()");
  assert.match(app.html(), /<option value="25" selected>25 a day<\/option>/, "an imported custom goal stays selectable");
});

/* ---------- review forecast ---------- */

const FC_NOW = "new Date(2026, 10, 5, 12)";
const seedDue = (app, specs) => app.run(`saved.questions = {}; saved.cards = {}; ${JSON.stringify(specs)}.forEach(([i, due, box, attempts]) => { saved.questions[QUESTIONS[i].id] = { box, due: eval(due), attempts, wrongs: 0, lastPicked: [], lastAnswered: 1, lastCorrect: true, lastGuessed: false, lastSure: false, note: '' }; })`);

test("forecast: overdue and today's reviews land on today, later days by calendar date, a week out in Later", () => {
  const app = load();
  seedDue(app, [
    [0, "new Date(2026, 10, 1).getTime()", 0, 1],      // overdue
    [1, "new Date(2026, 10, 5, 23, 59).getTime()", 1, 1],   // later today
    [2, "new Date(2026, 10, 6).getTime()", 2, 1],      // tomorrow, one minute after midnight
    [3, "new Date(2026, 10, 11, 20).getTime()", 3, 1], // +6
    [4, "new Date(2026, 10, 12).getTime()", 4, 1],     // +7: Later
    [5, "new Date(2026, 10, 12).getTime()", 4, 0]      // note only: not tracked
  ]);
  app.run(`saved.cards = { [CARDS[0].id]: { box: 1, due: new Date(2026, 10, 6, 9).getTime(), attempts: 1, wrongs: 0, lastAnswered: 1 } }`);
  const f = app.json(`reviewForecast(${FC_NOW})`);
  assert.deepEqual(f.days.map(d => d.q), [2, 1, 0, 0, 0, 0, 1]);
  assert.deepEqual(f.days.map(d => d.c), [0, 1, 0, 0, 0, 0, 0]);
  assert.deepEqual(f.later, { q: 1, c: 0 });
  assert.equal(f.days[0].key, "2026-11-05");
  assert.equal(f.days[6].key, "2026-11-11");
  assert.deepEqual(f.boxes, [1, 1, 1, 1, 1]);
  assert.equal(f.tracked, 5);
  assert.equal(f.unseen, app.run("QUESTIONS.length") - 5);
});

test("forecast: across a daylight-saving change each day still gets its own date", () => {
  const was = process.env.TZ;
  process.env.TZ = "America/New_York";   // 2026-03-08 is a 23-hour day there; the default zone may have no DST at all
  try {
    const app = load();
    seedDue(app, [[0, "new Date(2026, 2, 8, 12).getTime()", 1, 1], [1, "new Date(2026, 2, 9, 1).getTime()", 1, 1]]);
    const f = app.json("reviewForecast(new Date(2026, 2, 7, 12))");
    assert.deepEqual(f.days.map(d => d.q).slice(0, 3), [0, 1, 1]);
    assert.equal(new Date(2026, 2, 8, 12).getTimezoneOffset(), 240, "the zone really switched");
  } finally {
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  }
});

test("forecast: the panel names every day in text, and stays out of the way with nothing tracked", () => {
  const app = load();
  app.run("saved.questions = {}; saved.cards = {}; render()");
  assert.doesNotMatch(app.html(), /Review forecast/);
  seedDue(app, [[0, "Date.now()", 0, 1], [1, "Date.now() + 3 * 86400000", 1, 1]]);
  app.run("render()");
  assert.match(app.html(), /Review forecast/);
  assert.match(app.html(), /<p class="sr-only">Today 1 question; Tomorrow 0 questions;/);
  assert.match(app.html(), /<span>Today<\/span>/, "visible labels are short");
  assert.doesNotMatch(app.html(), /<span>Tomorrow<\/span>/);
  assert.match(app.html(), /Where your 2 tracked questions are:<\/strong> Missed \/ new 1 · 1 day 1 · 3 days 0/);
});

test("goal: choosing No goal clears it and says so", async () => {
  const app = load();
  app.run("saved.goal = 20; globalThis.said = []; { const real = announce; announce = m => { globalThis.said.push(m); return real(m); }; }");
  for (const fn of app.run("document.querySelector('#app')").listeners.change ?? []) await fn({ target: { id: "dailyGoal", value: "0", dataset: {} } });
  assert.equal(app.run("saved.goal"), 0);
  assert.ok(app.json("said").includes("Daily goal cleared."));
});

/* ---------- jump to (Ctrl+K) ---------- */

test("jump: Ctrl+K and Cmd+K open it, a plain K, Shift, Alt or an open modal do not", () => {
  const opts = {};
  const app = load({}, opts);
  let opened = 0;
  app.run("$('#jumpDlg')").showModal = () => { opened++; };
  assert.equal(app.key("k", null, { ctrlKey: true }), true);
  assert.equal(app.key("K", null, { metaKey: true }), true);
  assert.equal(opened, 2);
  app.key("k");
  app.key("k", null, { ctrlKey: true, shiftKey: true });
  app.key("k", null, { ctrlKey: true, altKey: true });
  app.key("k", null, { ctrlKey: true, repeat: true });
  opts.dialogOpen = true;
  assert.equal(app.key("k", null, { ctrlKey: true }), false);
  assert.equal(opened, 2);
});

test("jump: no words lists the screens, words match screens and chapters, long words add a practise entry", () => {
  const app = load();
  const none = app.json("jumpItems('')");
  assert.deepEqual(none.map(i => i.id), ["progress", "practice", "exam", "case", "study", "drill", "recall", "cheat", "pairs"]);
  assert.ok(none.every(i => i.kind === "Screen"), "no practise entry without words");
  const cheat = app.json("jumpItems('Cheat')");
  assert.deepEqual(cheat.map(i => i.kind), ["Screen", "Practice"]);
  assert.equal(cheat[1].id, "Cheat", "the practise entry keeps the typed words");
  const title = app.json("DATA.chapters[0].title");
  const hit = app.json(`jumpItems(${JSON.stringify(title.slice(0, 8))})`);
  assert.ok(hit.some(i => i.kind === "Chapter" && i.label === title));
  assert.ok(app.json("jumpItems('e')").length <= 10, "capped");
  assert.equal(app.json("jumpItems('qqqq')").length, 1, "only the practise entry when nothing else matches");
});

test("jump: Enter takes the first match; a chapter opens Study on it, a screen opens that screen", () => {
  const app = load();
  const input = app.run("$('#jumpInput')");
  input.value = "exam";
  input.listeners.input[0]();
  let prevented = false;
  input.listeners.keydown[0]({ key: "Enter", preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(app.run("S.mode"), "exam");
  const ch = app.json("DATA.chapters[1]");
  app.run(`jumpGo({ kind: 'Chapter', id: ${JSON.stringify(ch.id)}, label: 'x' })`);
  assert.equal(app.run("S.mode"), "study");
  assert.equal(app.run("S.study"), ch.id);
});

test("jump: a practise entry sets the search and builds a fresh set on Practice", () => {
  const app = load();
  app.run("jumpGo({ kind: 'Practice', id: 'guardrail', label: 'x' })");
  assert.equal(app.run("S.mode"), "practice");
  assert.equal(app.run("S.filters.search"), "guardrail");
  const ids = app.json("S.practice.queue.map(q => q.id)");
  assert.ok(ids.length > 0);
  const pool = app.json("filteredPool().map(q => q.id)");
  assert.ok(ids.every(id => pool.includes(id)), "every question in the set matches the search");
});

test("jump: typed words offer the starred, mistakes and trouble sets, and a set entry turns on only its own filter", () => {
  const app = load();
  assert.deepEqual(app.json("jumpItems('star')").filter(i => i.kind === "Set").map(i => [i.id, i.label]), [["starred", "Practise starred questions"]]);
  assert.deepEqual(app.json("jumpItems('mist')").filter(i => i.kind === "Set").map(i => i.id), ["mistakes"]);
  assert.deepEqual(app.json("jumpItems('trouble')").filter(i => i.kind === "Set").map(i => i.id), ["trouble"]);
  assert.equal(app.json("jumpItems('')").filter(i => i.kind === "Set").length, 0, "the empty list stays at the screens");
  app.run("saved.stars['CODE-07'] = true; S.filters.search = 'leftover'; S.filters.mistakes = true");
  app.run("jumpGo({ kind: 'Set', id: 'starred', label: 'Practise starred questions' })");
  assert.equal(app.run("S.mode"), "practice");
  assert.deepEqual(app.json("S.filters"), { domain: "all", skill: "all", mistakes: false, sure: false, guesses: false, trouble: false, starred: true, code: false, fix: false, format: false, search: "" });
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)"), ["CODE-07"], "only the starred question");
  app.run("jumpGo({ kind: 'Set', id: 'mistakes', label: 'Practise mistakes' })");
  assert.equal(app.run("S.filters.mistakes"), true);
  assert.equal(app.run("S.filters.starred"), false);
});

test("jump: leaving a running exam by a jump pauses its clock, like any other screen change", () => {
  const app = load();
  app.run("startExam(); S.mode = 'exam'; beginDwell()");
  assert.ok(app.run("S.exam.enteredAt") > 0);
  app.run("jumpGo({ kind: 'Chapter', id: DATA.chapters[0].id, label: 'x' })");
  assert.equal(app.run("S.mode"), "study");
  assert.equal(app.run("S.exam.enteredAt"), 0);
});

test("jump: Recall from a running exam pauses its clock, and a practise entry clears the other filters", () => {
  const app = load();
  app.run("startExam(); S.mode = 'exam'; beginDwell()");
  assert.ok(app.run("S.exam.enteredAt") > 0);
  app.run("jumpGo({ kind: 'Screen', id: 'recall', label: 'Recall cards' })");
  assert.equal(app.run("S.mode"), "recall");
  assert.equal(app.run("S.exam.enteredAt"), 0);
  app.run("S.filters.mistakes = true; S.filters.domain = 'genai'");
  app.run("jumpGo({ kind: 'Practice', id: 'guardrail', label: 'x' })");
  assert.deepEqual(app.json("S.filters"), { domain: "all", skill: "all", mistakes: false, sure: false, guesses: false, trouble: false, starred: false, code: false, fix: false, format: false, search: "guardrail" });
});

/* ---------- starred questions ---------- */

test("stars: the star button toggles a question, saves it, and the Starred chip practises only those", async () => {
  const app = load();
  const [a, b] = app.json("QUESTIONS.slice(0, 2).map(q => q.id)");
  await app.click({ act: "star", q: a });
  await app.click({ act: "star", q: b });
  assert.deepEqual(Object.keys(app.json("saved.stars")).sort(), [a, b].sort());
  assert.deepEqual(Object.keys(JSON.parse(app.store.get("ai103.progress.v1")).stars).sort(), [a, b].sort());
  assert.equal(app.run("starCount()"), 2);
  await app.click({ act: "star", q: b });
  assert.deepEqual(Object.keys(app.json("saved.stars")), [a]);
  await app.click({ act: "starred" });
  assert.equal(app.run("S.mode"), "practice");
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)"), [a]);
  assert.match(app.html(), /Starred \(1\)/);
  await app.click({ act: "star", q: "NOT-A-QUESTION" });
  assert.deepEqual(Object.keys(app.json("saved.stars")), [a], "an id the bank lacks is ignored");
});

test("stars: import keeps real ids only, merge unions both sides, reset clears them", () => {
  const app = load();
  const [a, b] = app.json("QUESTIONS.slice(0, 2).map(q => q.id)");
  assert.deepEqual(app.json(`sanitizeStars({ ${JSON.stringify(a)}: true, ${JSON.stringify(b)}: 1, nope: true, __proto__: true })`), { [a]: true });
  assert.deepEqual(app.json("sanitizeStars(null)"), {});
  assert.deepEqual(app.json("sanitizeStars([true])"), {});
  assert.deepEqual(Object.keys(app.json(`mergeProgress({ ...saved, stars: { ${JSON.stringify(a)}: true } }, { ...saved, stars: { ${JSON.stringify(b)}: true } }).stars`)).sort(), [a, b].sort());
  app.run(`saved.stars[${JSON.stringify(a)}] = true; resetAllProgress()`);
  assert.deepEqual(app.json("saved.stars"), {});
});

test("stars: the feedback shows the button in its current state, and old progress without stars still loads", async () => {
  const [a] = load().json("QUESTIONS.slice(0, 1).map(q => q.id)");
  const fresh = load({ "ai103.progress.v1": JSON.stringify({ v: 1, questions: {} }) });
  assert.deepEqual(fresh.json("saved.stars"), {});
  const app = load({ "ai103.progress.v1": JSON.stringify({ v: 1, questions: {}, stars: { [a]: true } }) });
  assert.equal(app.run("starCount()"), 1);
  app.run(`setMode('practice'); S.practice.queue = [QUESTION_BY_ID.get(${JSON.stringify(a)})]; S.practice.idx = 0; S.practice.picked = [0]`);
  await app.click({ act: "submit" });
  assert.match(app.run("practiceView()"), new RegExp(`data-act="star" data-q="${a}"[^>]*>★ Starred<`));
  await app.click({ act: "star", q: a });
  assert.match(app.run("practiceView()"), new RegExp(`data-act="star" data-q="${a}"[^>]*>☆ Star for later<`));
});

test("results list every other question under Answered correctly, once, without a wrong-answer prompt", () => {
  const app = load();
  app.run("startExam()");
  app.run(`const [a, b, c] = S.exam.queue;
    S.exam.picks = { [a.id]: a.answer, [b.id]: b.answer, [c.id]: [c.options.findIndex((_, i) => !c.answer.includes(i))] };
    S.exam.flags = { [b.id]: true };
    S.exam.idx = 3;`);
  const [a, b, c] = app.json("S.exam.queue.slice(0, 3).map(q => q.id)");
  app.run("finishExam()");
  const html = app.html();
  const panel = html.slice(html.indexOf('id="rightPanel"'), html.indexOf("Past attempts"));
  assert.match(panel, /Answered correctly/);
  assert.match(panel, new RegExp(`<strong>${a}</strong>`), "a plain correct answer is listed");
  assert.doesNotMatch(panel, new RegExp(`<strong>${b}</strong>`), "a flagged correct one is already under Flagged for review");
  assert.doesNotMatch(panel, new RegExp(`<strong>${c}</strong>`), "a miss is already under Questions to review");
  assert.doesNotMatch(panel, /Copy re-learn prompt/);
  assert.match(panel, /1 question<\/span>/, "unanswered ones are misses, so only the one plain correct answer is here");
  const none = load();
  none.run("startExam(); finishExam()");
  assert.doesNotMatch(none.html(), /Answered correctly/, "an empty paper has none");
});

test("streak: this week runs Monday to today, last week is the Monday-to-Sunday before it", () => {
  const app = load();
  // Wed 2026-11-04: this week Mon 11-02 on; last week Mon 10-26 to Sun 11-01.
  app.run("saved.activity = { '2026-10-25': 50, '2026-10-26': 3, '2026-11-01': 4, '2026-11-02': 5, '2026-11-04': 7, '2026-11-05': 90 }");
  const st = app.json("activityStats(new Date(2026, 10, 4, 12))");
  assert.equal(st.week, 12, "Monday and Wednesday only: Thursday is in the future");
  assert.equal(st.lastWeek, 7, "Sunday 10-25 belongs to the week before last");
  const mon = app.json("activityStats(new Date(2026, 10, 9, 12))");
  assert.equal(mon.week, 0, "a new Monday starts at zero");
  assert.equal(mon.lastWeek, 12 + 90, "and the week just ended is now last week");
});

test("streak: the panel shows the week totals, last week only when there was one", () => {
  const app = load();
  app.run("saved.activity = { [todayKey()]: 4 }; render()");
  assert.match(app.html(), /This week \(from Monday\)<\/span><b>4<\/b>/);
  app.run(`saved.activity = { [todayKey()]: 4, [dayStep(todayKey(), -7)]: 6 }; render()`);
  assert.match(app.html(), /This week \(from Monday\)<\/span><b>4 · last week 6<\/b>/);
});

/* ---------- diagrams (a Mermaid flowchart subset, drawn at build time) ---------- */

test("diagram: parses nodes, shapes, chained edges and edge labels", () => {
  const d = parseDiagram("flowchart LR\n  A[Start] --> B(Round) -->|yes| C{Pick?}\n  B --> D\n  E");
  assert.equal(d.dir, "LR");
  assert.deepEqual(d.nodes.map(n => [n.id, n.label, n.shape]), [["A", "Start", "box"], ["B", "Round", "round"], ["C", "Pick?", "decision"], ["D", "D", "box"], ["E", "E", "box"]]);
  assert.deepEqual(d.edges, [{ from: "A", to: "B", label: "" }, { from: "B", to: "C", label: "yes" }, { from: "B", to: "D", label: "" }]);
  assert.equal(parseDiagram("graph TB\nA --> B").dir, "TD");
});

test("diagram: a typo fails loudly instead of drawing a wrong picture", () => {
  assert.throws(() => parseDiagram("A --> B"), /must start with/);
  assert.throws(() => parseDiagram("flowchart LR"), /no nodes/);
  assert.throws(() => parseDiagram("flowchart LR\nA[ok --> B"), /cannot read node/);
  assert.throws(() => parseDiagram("flowchart LR\n" + Array.from({ length: 30 }, (_, i) => `N${i}`).join(" --> ")), /more than 24 nodes/);
});

test("diagram: the SVG draws every node and edge, says the same in words, and escapes labels", () => {
  const svg = renderDiagram("flowchart TD\n  A[Fetch & parse] -->|\"yes\"| B[Don't stop]\n  B --> C[Answer]", "How it works");
  assert.match(svg, /^<figure class="diagram"><svg role="img"/);
  assert.ok((svg.match(/<rect /g) || []).length >= 3);
  assert.equal((svg.match(/<line /g) || []).length, 2, "both edges");
  assert.match(svg, /aria-label="How it works: Fetch &amp; parse leads to Don&#39;t stop \(&quot;yes&quot;\); Don&#39;t stop leads to Answer"/);
  assert.doesNotMatch(svg, /Fetch & parse/, "label text is escaped");
  const ids = [...svg.matchAll(/id="(dg[0-9a-z]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, 1);
  assert.notEqual(ids[0], /id="(dg[0-9a-z]+)"/.exec(renderDiagram("flowchart LR\nA --> B"))[1], "another diagram gets another marker id");
  assert.ok(svg.includes(`marker-end="url(#${ids[0]})"`));
});

test("diagram: arrows that would cross boxes, and syntax the subset cannot draw, fail the build", () => {
  assert.throws(() => renderDiagram("flowchart LR\nA --> B --> C --> A"), /skips a rank or points backwards/, "a cycle");
  assert.throws(() => renderDiagram("flowchart LR\nA --> B --> C\nA --> C"), /skips a rank/, "an edge over the middle node");
  assert.throws(() => parseDiagram("flowchart LR\nA --> A"), /loop onto itself/);
  assert.throws(() => parseDiagram("flowchart LR\nA -->|ten chars!| B"), /longer than 9/);
  assert.equal(parseDiagram("flowchart LR\nA -->|nine char| B").edges[0].label, "nine char");
  assert.throws(() => parseDiagram("flowchart LR\nA[(db)] --> B"), /does not draw/, "cylinder shape");
  assert.throws(() => parseDiagram("flowchart LR\nA[Fetch <b>docs</b>] --> B"), /does not draw/, "markup in a label");
  assert.equal(parseDiagram("flowchart LR\nA[\"quoted\"] --> B").nodes[0].label, "quoted", "surrounding quotes are dropped");
});

test("diagram: a ranked layout flows one way", () => {
  const lr = renderDiagram("flowchart LR\nA --> B"), td = renderDiagram("flowchart TD\nA --> B");
  const size = h => /viewBox="0 0 (\d+) (\d+)"/.exec(h).slice(1).map(Number);
  assert.ok(size(lr)[0] > size(lr)[1], "left to right is wider than tall");
  assert.ok(size(td)[1] > size(td)[0], "top down is taller than wide");
});

test("diagram: the page ships the drawn figure, not the diagram source", () => {
  const app = load();
  assert.ok(app.run("QUESTION_BY_ID.get('GEN-10').diagramHtml"));
  assert.equal(app.run("QUESTION_BY_ID.get('GEN-10').diagram"), undefined);
});

test("diagram: a mermaid fence in a chapter becomes the figure, other fences stay code", () => {
  const html = renderMarkdown(["# T", "", "```mermaid", "flowchart LR", "A --> B", "```", "", "```", "flowchart LR", "```"].join("\n"));
  assert.match(html, /<figure class="diagram">/);
  assert.equal((html.match(/<pre><code>/g) || []).length, 1);
  assert.throws(() => renderMarkdown("```mermaid\nnot a diagram\n```"), /must start with/);
});

test("diagram: GEN-10 carries one in the feedback and the exam review, after the answer only", async () => {
  const app = load();
  assert.ok(app.run("QUESTION_BY_ID.get('GEN-10').diagramHtml"), "the page data has the drawn figure");
  app.run("setMode('practice'); S.practice.queue = [QUESTION_BY_ID.get('GEN-10')]; S.practice.idx = 0; S.practice.picked = [0]");
  assert.doesNotMatch(app.run("practiceView()"), /class="diagram"/, "the figure waits until the answer is submitted");
  await app.click({ act: "submit" });
  assert.match(app.run("practiceView()"), /class="diagram"/);
  assert.match(app.run("reviewDetails([{ q: QUESTION_BY_ID.get('GEN-10'), picked: [0] }])"), /class="diagram"/);
  assert.doesNotMatch(app.run("reviewDetails([{ q: QUESTIONS.find(x => !x.diagramHtml), picked: [0] }])"), /class="diagram"/);
});

test("imports a saved AI-103 progress file unchanged", async () => {
  // engine/fixtures/ai103-progress.json is what exportProgress downloaded for a few answers, a card and a lab.
  const fixtureText = readFileSync(path.join(dir, "fixtures/ai103-progress.json"), "utf8");
  const app = load();
  app.run(`importProgress({ text: () => Promise.resolve(${JSON.stringify(fixtureText)}) }, 'replace')`);
  await new Promise(r => setImmediate(r));
  assert.deepEqual(JSON.parse(app.store.get("ai103.progress.v1")), { ...JSON.parse(fixtureText), reserve: { at: 0, ids: [], caseId: "" } });
  assert.match(app.run("S.status"), /^Imported /);
});

/* ---------- exam id in the progress file (R21) ---------- */

const importText = async (app, text, mode = "replace") => {
  app.run(`importProgress({ text: () => Promise.resolve(${JSON.stringify(text)}) }, ${JSON.stringify(mode)})`);
  await new Promise(r => setImmediate(r));
};
const otherRoot = makeFixtureRoot("x");
const otherBuilt = runEngine("build-quiz.mjs", ["--exam", "x"], otherRoot);
const otherPage = path.join(otherRoot, "site", "quiz.html");
test.after(() => rmSync(otherRoot, { recursive: true, force: true }));
const legacyText = () => readFileSync(path.join(dir, "fixtures/ai103-progress.json"), "utf8");

test("an exported progress file names its exam, and an import never stores that field", async () => {
  const app = load({ "ai103.progress.v1": legacyText() });
  app.run("download = (name, body) => { globalThis.__out = body; }");
  app.run("exportProgress()");
  const exported = JSON.parse(app.run("globalThis.__out"));
  assert.equal(exported.exam, "ai103");
  assert.equal(app.json("saved").exam, undefined, "the stored progress has no exam key");
  const fresh = load();
  await importText(fresh, app.run("globalThis.__out"));
  assert.match(fresh.run("S.status"), /^Imported /);
  assert.equal(JSON.parse(fresh.store.get("ai103.progress.v1")).exam, undefined);
  assert.equal(fresh.json("saved").exam, undefined);
});

test("a progress file for another exam is refused and names both exams", async () => {
  const app = load();
  const before = app.store.get("ai103.progress.v1");
  await importText(app, JSON.stringify({ ...JSON.parse(legacyText()), exam: "ai200" }));
  assert.equal(app.store.get("ai103.progress.v1"), before, "progress unchanged");
  assert.match(app.run("S.status"), /ai200/);
  assert.match(app.run("S.status"), /ai103/);
  assert.match(app.run("S.status"), /unchanged/);
});

test("a progress file with no exam id imports into AI-103 but not into another exam", async () => {
  const app = load();
  await importText(app, legacyText());
  assert.match(app.run("S.status"), /^Imported /);
  assert.equal(otherBuilt.status, 0, otherBuilt.stderr);
  const other = load({}, { page: otherPage });
  await importText(other, legacyText());
  assert.equal(other.store.get("x.progress.v1"), undefined, "nothing saved");
  assert.match(other.run("S.status"), /unchanged/);
  assert.doesNotMatch(other.run("S.status"), /^Imported /);
  await importText(other, JSON.stringify({ ...JSON.parse(legacyText()), exam: "x" }));
  assert.match(other.run("S.status"), /^Imported /, "a file written by that exam's own export is accepted");
});

test("a file that is not a progress file still gets the not-a-progress-file message", async () => {
  const app = load();
  await importText(app, JSON.stringify({ exam: "ai200" }));
  assert.match(app.run("S.status"), /^This is not an AI-103 progress file/);
});

/* ---------- parts switched off in exam.json (R10, R24) ---------- */

// One fixture page, built once: every optional part off. Other pages use load(store, { page }).
const OFF = { caseStudies: false, conflicts: false, labs: false, finalWeek: false };
const offRoot = makeFixtureRoot("x", { parts: OFF });
const built = runEngine("build-quiz.mjs", ["--exam", "x"], offRoot);
const offPage = path.join(offRoot, "site", "quiz.html");
const offHtml = built.status === 0 ? readFileSync(offPage, "utf8") : "";
test.after(() => rmSync(offRoot, { recursive: true, force: true }));

test("the fixture exam with every part off builds", () => assert.equal(built.status, 0, built.stderr));

test("the payload carries parts only when one is off", () => {
  assert.equal(load().run("DATA.parts"), undefined);
  assert.deepEqual(load({}, { page: offPage }).json("DATA.parts"), OFF);
});

test("with the parts off the page has no case-studies nav button and no case, lab or source-trap view", () => {
  assert.doesNotMatch(offHtml, /data-mode="case"/);
  const app = load({}, { page: offPage });
  for (const m of ["progress", "practice", "exam", "study", "drill", "recall", "cheat"]) {
    app.run(`setMode(${JSON.stringify(m)})`);   // a view that touches a missing part would throw
    assert.doesNotMatch(app.html().replace(/<script[\s\S]*?<\/script>/g, ""), /<h2>Hands-on labs|hands-on labs —|Case stud|source trap/i, m);   // a chapter file titled "Hands-on labs" is reading material, not the labs view
  }
  assert.doesNotMatch(app.run("recallPanel()"), /source traps/);
});

test("with the parts off Jump to and the hash cannot reach case studies", () => {
  const app = load({}, { page: offPage, hash: "case" });
  assert.equal(app.run("S.mode"), "progress");
  assert.ok(!app.run("jumpItems('')").some(i => i.id === "case"));
  assert.ok(!app.run("jumpItems('case')").some(i => i.kind === "Screen"));
  assert.equal(app.run("HASH_MODES.has('case')"), false);
});

test("with the parts off the coach prompt and the final-week plan mention no labs or final-week plan", () => {
  const app = load({}, { page: offPage });
  assert.doesNotMatch(app.run("buildCoachPrompt()"), /labs done/);
  for (const d of [6, 5, 3]) {
    app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(d))} }`);
    assert.doesNotMatch(app.run("planPanel()"), /final week plan|Labs that cover|Your weakest|two weakest/, "day " + d);
  }
});

// The four switches are independent: one fixture page per mixed case.
const mixedPage = parts => {
  const root = makeFixtureRoot("x", { parts: { caseStudies: true, conflicts: true, labs: true, finalWeek: true, ...parts } });
  const r = runEngine("build-quiz.mjs", ["--exam", "x"], root);
  test.after(() => rmSync(root, { recursive: true, force: true }));
  return { r, page: path.join(root, "site", "quiz.html") };
};
const labsOff = mixedPage({ labs: false }), weekOff = mixedPage({ finalWeek: false });

test("labs off with the final-week plan on: the plan and its hint mention no lab", () => {
  assert.equal(labsOff.r.status, 0, labsOff.r.stderr);
  const app = load({}, { page: labsOff.page });
  app.run("saved.exams = [{ at: Date.now(), answered: 5, correct: 2, total: 5, domains: { [DOMAINS[0].id]: [1, 5] } }]");   // a weakest domain, so the hint reaches its lab sentence
  for (const d of [6, 5, 3]) {
    app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(d))} }`);
    const panel = app.run("planPanel()");
    assert.match(panel, /final week plan/, "the plan itself stays, day " + d);
    if (d < 7 && d > 4) assert.match(panel, /weakest/i, "the hint is shown, day " + d);
    assert.doesNotMatch(app.run(`weakHint(${d})`), /\blabs?\b/i, "day " + d);   // the plan row is the exam's own text (ai103's here), so only the hint is checked
    assert.doesNotMatch(panel, /No lab|Labs that cover/, "day " + d);
  }
});

test("final-week plan off with labs on: no plan row or hint, labs stay", () => {
  assert.equal(weekOff.r.status, 0, weekOff.r.stderr);
  const app = load({}, { page: weekOff.page });
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(5))} }`);
  assert.doesNotMatch(app.run("planPanel()"), /final week plan|Labs that cover|Your weakest/);
  assert.match(app.run("labsPanel()"), /Hands-on labs/);
});

test("the all-off page description does not advertise case studies", () => {
  assert.doesNotMatch(offHtml.match(/<meta name="description"[^>]*>/)[0], /case studies/i);
});

test("with every part on the default page keeps case studies, labs, source traps and the final-week plan", () => {
  assert.match(html, /data-mode="case"/);
  const app = load();
  assert.equal(app.run("HASH_MODES.has('case')"), true);
  assert.ok(app.run("jumpItems('')").some(i => i.id === "case"));
  assert.match(app.run("labsPanel()"), /Hands-on labs/);
  assert.match(app.run("recallPanel()"), /source traps/);
  assert.match(app.run("buildCoachPrompt()"), /labs done/);
  app.run(`saved.plan = { examDate: ${JSON.stringify(dayKey(3))} }`);
  assert.match(app.run("planPanel()"), /final week plan/);
});

/* ---------- lab cost and cleanup (R13) ---------- */

// Fixture exam whose lab 1 carries both lines (with markup, to prove it is escaped); built once.
const costRoot = makeFixtureRoot("x");
{
  const f = path.join(costRoot, "exams", "x", "11-labs.md");
  writeFileSync(f, readFileSync(f, "utf8").replace(/^(## Lab 1 — .*)$/m, "$1\n\n**Cost:** about $2 <b>of</b> tokens\n\n**Cleanup:** delete the resource group\n"));
}
const costBuilt = runEngine("build-quiz.mjs", ["--exam", "x"], costRoot);
const costPage = path.join(costRoot, "site", "quiz.html");
test.after(() => rmSync(costRoot, { recursive: true, force: true }));

test("a lab with Cost and Cleanup shows both lines, escaped, and the others show none", () => {
  assert.equal(costBuilt.status, 0, costBuilt.stderr);
  const app = load({}, { page: costPage });
  const panel = app.run("labsPanel()");
  assert.match(panel, /Cost: about \$2 &lt;b&gt;of&lt;\/b&gt; tokens/);
  assert.match(panel, /Cleanup: delete the resource group/);
  assert.equal(panel.split("Cleanup: ").length, 2, "only lab 1 has the lines");
});

test("AI-103's payload labs carry no cost or cleanup keys and its tracker shows no such line", () => {
  const app = load();
  assert.ok(app.json("DATA.labs").every(l => !("cost" in l) && !("cleanup" in l)));
  assert.doesNotMatch(app.run("labsPanel()"), /Cost: |Cleanup: /);
});

/* ---- Ready to book? ---- */
const bookExam = (pct, extra = {}) => ({ at: 1, correct: pct, total: 100, answered: 100, domains: { plan: [pct, 100], genai: [pct, 100] }, missed: [], expiredAway: false, ...extra });
const bookChecks = app => app.json("bookingCheck()").checks.map(c => c.ok);

test("booking check: a fresh profile meets nothing except the empty sure-and-wrong list", () => {
  const app = load();
  assert.deepEqual(bookChecks(app), [false, false, false, false, true]);
  assert.equal(app.json("bookingCheck().ready"), false);
  assert.match(app.run("progressView()"), /Ready to book\?[\s\S]*1 of 5 met/);
});

test("booking check: only closed-book full-draw exams count, and every bar must clear", () => {
  const app = load();
  // three strong exams, but two of them are open-book / weak-spot papers: only one is fair
  app.run(`saved.exams.push(${JSON.stringify(bookExam(90))}, ${JSON.stringify(bookExam(90, { openBook: true }))}, ${JSON.stringify(bookExam(90, { focus: true }))})`);
  assert.deepEqual(bookChecks(app).slice(0, 2), [false, false]);
  app.run(`saved.exams.push(${JSON.stringify(bookExam(85))}, ${JSON.stringify(bookExam(80))})`);
  assert.deepEqual(bookChecks(app).slice(0, 2), [true, true], "80% is exactly pass mark + 10");
  app.run(`saved.exams.push(${JSON.stringify(bookExam(79))})`);
  assert.equal(bookChecks(app)[1], false, "one score under the bar fails the last-three check");
});

test("booking check: a weak domain in the latest exam, unseen questions and sure-and-wrong each block it", () => {
  const app = load();
  app.run(`saved.exams.push(${JSON.stringify(bookExam(95, { domains: { plan: [95, 100], genai: [60, 100] } }))})`);
  assert.equal(bookChecks(app)[2], false);
  assert.match(app.json("bookingCheck().checks[2].detail"), /Generative AI/);
  app.run(`saved.exams.push(${JSON.stringify(bookExam(95))})`);
  assert.equal(bookChecks(app)[2], true);
  app.run("QUESTIONS.forEach(q => { saved.questions[q.id] = { box: 2, due: 0, attempts: 1, wrongs: 0, lastPicked: [0], lastAnswered: 1, lastCorrect: true, lastGuessed: false, lastSure: true, note: '' }; })");
  assert.equal(bookChecks(app)[3], true);
  assert.equal(bookChecks(app)[4], true);
  app.run("saved.questions[QUESTIONS[0].id].lastCorrect = false");
  assert.equal(bookChecks(app)[4], false);
});

test("booking check: all five met reads 'All checks met' with the study-checklist caveat", () => {
  const app = load();
  app.run(`saved.exams.push(${JSON.stringify(bookExam(90))}, ${JSON.stringify(bookExam(90))}, ${JSON.stringify(bookExam(90))})`);
  app.run("QUESTIONS.forEach(q => { saved.questions[q.id] = { box: 2, due: 0, attempts: 1, wrongs: 0, lastPicked: [0], lastAnswered: 1, lastCorrect: true, lastGuessed: false, lastSure: false, note: '' }; })");
  assert.equal(app.json("bookingCheck().ready"), true);
  const view = app.run("progressView()");
  assert.match(view, /All checks met/);
  assert.match(view, /not a predicted score/);
});

/* ---------- honest practice: shuffled repeats, first-try score, miss reasons, STE prompts ---------- */

test("options keep the bank order the first time and move on a repeat, while saved picks stay bank indices", async () => {
  const app = load();
  const id = app.json("QUESTIONS.find(q => q.type === 'single' && q.options.length === 4).id");
  const q = `QUESTION_BY_ID.get(${JSON.stringify(id)})`;
  assert.deepEqual(app.json(`viewOrder(${q})`), [0, 1, 2, 3]);
  const seen = new Set();
  for (let n = 1; n <= 12; n++) {
    app.run(`recordAnswer(${JSON.stringify(id)}, ${q}.answer, true); freshOrders([${q}])`);
    const order = app.json(`viewOrder(${q})`);
    assert.deepEqual(order.slice().sort(), [0, 1, 2, 3], "a permutation");
    seen.add(order.indexOf(app.json(`${q}.answer[0]`)));
  }
  assert.ok(seen.size >= 3, "the right option does not stay on one letter");
  // screen order, letters, answer line and digit keys must agree
  app.run(`practiseIds([${JSON.stringify(id)}])`);
  const order = app.json(`viewOrder(${q})`);
  assert.deepEqual([...app.html().matchAll(/data-act="pick" data-i="(\d)"/g)].map(m => Number(m[1])), order);
  const at = order.indexOf(app.json(`${q}.answer[0]`));
  await app.key(String(at + 1));
  app.run("submitAnswer()");
  assert.equal(app.run("S.practice.answers[S.practice.queue[0].id].correct"), true, "the digit picks what is shown there");
  assert.deepEqual(app.json(`viewOrder(${q})`), order, "feedback keeps the order that was answered");
  assert.ok(app.html().includes("Answer: " + String.fromCharCode(65 + at)));
  assert.deepEqual(app.json(`saved.questions[${JSON.stringify(id)}].lastPicked`), app.json(`${q}.answer`));
});

test("across the bank a repeat spreads the right option over the letters", () => {
  const app = load();
  const n = app.json(`(() => {
    const out = [0, 0, 0, 0];
    for (const q of QUESTIONS) if (q.type === 'single' && q.options.length === 4){
      saved.questions[q.id] = { attempts: 1 };
      out[viewOrder(q).indexOf(q.answer[0])]++;
    }
    return out;
  })()`);
  const total = n.reduce((a, b) => a + b, 0);
  assert.ok(n.every(x => x / total > 0.17 && x / total < 0.33), "letters: " + n);
});

test("prompt letters match the shuffled options, and rows questions never move", () => {
  const app = load();
  const id = app.json("QUESTIONS.find(q => q.type === 'multi').id");
  const q = `QUESTION_BY_ID.get(${JSON.stringify(id)})`;
  app.run(`recordAnswer(${JSON.stringify(id)}, [0], false)`);
  const prompt = app.run(`buildLearnPrompt(${q}, [0])`);
  const right = prompt.split("CORRECT ANSWER:\n")[1].split("\n\n")[0].split("\n");
  const options = prompt.split("OPTIONS\n")[1].split("\n\n")[0].split("\n");
  assert.equal(right.length, app.json(`${q}.answer.length`));
  for (const line of right) assert.ok(options.includes(line), line);
  assert.deepEqual(right, right.slice().sort(), "letters read in order");
  const rows = app.json(`(() => { const r = QUESTIONS.find(q => q.type === 'rows'); recordAnswer(r.id, r.answer, true); return viewOrder(r); })()`);
  assert.deepEqual(rows, rows.map((_, i) => i));
});

test("a reloaded exam shows the same option order, even after an answer was recorded", () => {
  const store = {};
  const app = load(store);
  app.run("for (const q of QUESTIONS) recordAnswer(q.id, q.answer, true); startExam(); S.exam.picks[S.exam.queue[0].id] = S.exam.queue[0].answer.slice(); advanceExam()");
  const before = app.json("S.exam.queue.filter(q => !q.caseId).map(q => viewOrder(q))");
  assert.equal(app.json("Object.keys(S.exam.recorded).length"), 1);
  const again = load({ "ai103.progress.v1": app.run("localStorage.getItem(KEY_PROGRESS)"), "ai103.exam.v1": app.run("localStorage.getItem(KEY_EXAM)") });
  again.run("S.exam = loadExamSnapshot()");
  assert.deepEqual(again.json("S.exam.queue.filter(q => !q.caseId).map(q => viewOrder(q))"), before);
});

test("the first-try score counts only questions never answered before the paper", () => {
  const app = load();
  app.run("for (const q of QUESTIONS.slice(0, -40)) recordAnswer(q.id, q.answer, true); startExam()");
  const fresh = app.json("S.exam.queue.filter(q => S.exam.fresh[q.id]).map(q => q.id)");
  assert.deepEqual(fresh, app.json("S.exam.queue.filter(q => q.caseId || !hasHistory(saved.questions[q.id])).map(q => q.id)"));
  assert.deepEqual(app.json("loadExamSnapshot().fresh"), app.json("S.exam.fresh"), "survives a reload");
  app.run(`for (const q of S.exam.queue) if (!S.exam.fresh[q.id] || q.id === ${JSON.stringify(fresh[0])}) S.exam.picks[q.id] = q.answer.slice(); finishExam()`);
  assert.deepEqual(app.json("saved.exams.at(-1).fresh"), [1, fresh.length]);
  assert.match(app.html(), new RegExp(`First-try score: \\d+% \\(1 of ${fresh.length}\\)`));
  assert.match(app.run("examHistoryPanel()"), /First try \d+% \(1 of/);
  assert.match(app.run("buildCoachPrompt()"), /first try, on questions never answered before/);
  assert.deepEqual(app.json("sanitizeProgress(JSON.parse(JSON.stringify(saved))).exams.at(-1).fresh"), [1, fresh.length]);
  assert.equal(app.run("sanitizeExams([{ at: 1, total: 5, correct: 1, fresh: [4, 9] }])[0].fresh"), undefined, "an impossible pair is dropped");
  // an attempt or snapshot from before this feature shows no figure
  app.run("delete S.exam.fresh; render()");
  assert.doesNotMatch(app.html(), /First-try score/);
});

test("a miss reason is saved, survives reload and merge, and clears on the next answer", async () => {
  const app = load();
  const id = app.json("QUESTIONS.find(q => q.type === 'single').id");
  const q = `QUESTION_BY_ID.get(${JSON.stringify(id)})`;
  const wrong = app.json(`${q}.options.findIndex((_, i) => !${q}.answer.includes(i))`);
  app.run(`practiseIds([${JSON.stringify(id)}]); togglePick(${wrong}); submitAnswer()`);
  assert.match(app.html(), /Why did you miss it\?/);
  assert.equal(app.run("missWhyPanel()"), "", "no panel before a reason is given");
  await app.click({ act: "miss-why", q: id, why: "confused" });
  assert.equal(app.run(`saved.questions[${JSON.stringify(id)}].missWhy`), "confused");
  // a saved miss with a reason must load: the reasons are read while progress loads
  const again = load({ "ai103.progress.v1": app.run("localStorage.getItem(KEY_PROGRESS)") });
  assert.equal(again.run(`saved.questions[${JSON.stringify(id)}].missWhy`), "confused");
  assert.equal(again.run("progressError"), "");
  assert.equal(again.run(`mergeProgress(saved, saved).questions[${JSON.stringify(id)}].missWhy`), "confused");
  assert.match(again.run("missWhyPanel()"), new RegExp(`Mixed up two services[\\s\\S]*data-ids="${id}"`));
  assert.match(again.run(`buildLearnPrompt(${q}, [${wrong}])`), /WHY I THINK I MISSED IT: Mixed up two services/);
  assert.match(again.run("buildCoachPrompt()"), /Mixed up two services 1/);
  again.run(`setMissWhy(${JSON.stringify(id)}, "constructor")`);
  assert.equal(again.run(`saved.questions[${JSON.stringify(id)}].missWhy`), "confused", "an unknown reason is ignored");
  await again.click({ act: "miss-why", q: id, why: "confused" });
  assert.equal(again.run(`saved.questions[${JSON.stringify(id)}].missWhy`), undefined, "a second press removes it");
  app.run(`recordAnswer(${JSON.stringify(id)}, ${q}.answer, true)`);
  assert.equal(app.run(`saved.questions[${JSON.stringify(id)}].missWhy`), undefined, "a right answer clears it");
  assert.equal(app.run(`missWhyChips(${JSON.stringify(id)})`), "");
});

test("both AI prompts carry the Simplified Technical English rules", () => {
  const app = load();
  for (const text of [app.run("buildLearnPrompt(QUESTIONS[0], [0])"), app.run("buildCoachPrompt()")]) {
    assert.match(text, /ASD-STE100 Simplified Technical English/);
    assert.match(text, /maximum of 20 words in an instruction and 25 words/);
    assert.match(text, /Keep product names, code, and exam terms exact/);
  }
  const learn = app.run("buildLearnPrompt(QUESTIONS[0], [0])");
  assert.deepEqual([...learn.matchAll(/^(\d)\. [A-Z]/gm)].map(m => m[1]), ["1", "2", "3", "4", "5", "6"]);
});

/* ---------- final mock ---------- */

const answer = (app, id, right = true) => app.run(`recordAnswer(${JSON.stringify(id)}, ${right} ? QUESTION_BY_ID.get(${JSON.stringify(id)}).answer : [], ${right})`);

test("final mock: setting it aside holds a full unseen paper and one untouched case, and nothing else shows them", async () => {
  const app = load();
  const done = app.json("QUESTIONS.filter((q, i) => i % 9 === 0).map(q => q.id)");
  for (const id of done) answer(app, id);
  app.run("recordCase(CASES[0].id, 3, 5)");
  await app.click({ act: "reserve-final" });
  const { ids, caseId, at } = app.json("saved.reserve");
  assert.equal(ids.length, 51);
  assert.ok(at > 0);
  assert.equal(ids.filter(id => done.includes(id)).length, 0, "only never-answered questions");
  assert.deepEqual(app.json("saved.reserve.ids.map(id => QUESTION_BY_ID.get(id)).reduce((m, q) => (m[q.domain] = (m[q.domain] || 0) + 1, m), {})"), app.json("DRAW"));
  assert.ok(caseId && caseId !== app.run("CASES[0].id"));

  const held = "q => isHeld(q)";
  assert.equal(app.run(`filteredPool().some(${held})`), false, "practice");
  app.run(`S.filters.search = ${JSON.stringify(ids[0])}`);
  assert.equal(app.run(`filteredPool().some(${held})`), false, "search by id");
  app.run("S.filters.search = ''");
  assert.equal(app.run(`gapQueue().some(${held})`), false, "gap set");
  assert.equal(app.run(`unseenQuestions().some(${held})`), false, "daily plan");
  assert.equal(app.run(`DATA.chapters.some(c => chapterQuestions(c.id).some(${held}))`), false, "study");
  for (let i = 0; i < 15; i++) assert.equal(app.run(`drawExamReal(${i % 2 === 0}).some(${held})`), false, "exam papers");
  app.run(`S.caseId = ${JSON.stringify(caseId)}; setMode('case')`);
  assert.notEqual(app.run("S.caseId"), caseId, "case studies");
  assert.doesNotMatch(app.html(), new RegExp(`data-id="${caseId}"`));
  for (let i = 0; i < 6; i++) { await app.click({ act: "next-case" }); assert.notEqual(app.run("S.caseId"), caseId); }
});

test("final mock: a set already running drops the held questions, but not the one on screen", async () => {
  const app = load();
  app.run("setMode('practice'); S.practice.queue = QUESTIONS.slice(); S.practice.idx = 0");
  await app.click({ act: "reserve-final" });
  assert.equal(app.run("isHeld(S.practice.queue[0])"), false);
  assert.equal(app.run("S.practice.queue.some(isHeld)"), true);
  app.run("S.mode = 'practice'; advance()");
  assert.equal(app.run("S.practice.queue.some(isHeld)"), false);
});

test("final mock: it is closed book, sat once, survives a reload, and is labelled in the results and history", async () => {
  const app = load();
  await app.click({ act: "reserve-final" });
  const { ids, caseId } = app.json("saved.reserve");
  app.run("S.openBook = true; ask = async () => false");
  await app.click({ act: "start-final" });
  assert.equal(app.run("S.exam"), null, "a cancelled dialog starts nothing");
  assert.equal(app.run("saved.reserve.ids.length"), 51);
  app.run("ask = async () => true");
  await app.click({ act: "start-final" });
  assert.deepEqual(app.json("S.exam.queue.filter(q => !q.caseId).map(q => q.id)").sort(), ids.slice().sort());
  assert.equal(app.run("S.exam.queue.at(-1).caseId"), caseId);
  assert.equal(app.run("S.exam.final && !S.exam.openBook"), true);
  assert.equal(app.run("saved.reserve.ids.length"), 0, "used up at the start");
  assert.equal(app.run("Object.keys(S.exam.fresh).length"), 56, "every question is new");

  const again = load(Object.fromEntries(app.store));
  assert.equal(again.run("S.exam.final"), true);
  again.run("finishExam(true)");
  assert.equal(again.run("saved.exams.at(-1).final || saved.exams[0].final"), true);
  assert.match(again.run("examResults(S.exam)"), /final mock/i);
  assert.match(again.run("examHistoryPanel()"), /Final mock/);
  assert.equal(again.json("sanitizeProgress(saved).exams").some(e => e.final), true);
});

test("final mock: a domain short of unseen questions is filled with the ones answered longest ago", async () => {
  const app = load();
  const text = app.json("QUESTIONS.filter(q => q.domain === 'text').map(q => q.id)");
  text.forEach((id, i) => { if (i > 1) { answer(app, id); app.run(`saved.questions[${JSON.stringify(id)}].lastAnswered = ${1e12 + i}`); } });
  await app.click({ act: "reserve-final" });
  assert.equal(app.run("saved.reserve.ids.length"), 46, "7 text questions wanted, 2 unseen");
  assert.match(app.run("finalMockPanel()"), /5 will be ones you answered longest ago/);
  const paper = app.json("finalPaper().filter(q => !q.caseId).map(q => q.id)");
  assert.equal(paper.length, 51);
  assert.equal(new Set(paper).size, 51);
  assert.deepEqual(paper.filter(id => text.includes(id)).sort(), text.slice(0, 7).sort(), "the 2 unseen and the 5 oldest");
});

test("final mock: holding and releasing never move the day's plan count, and the newer state wins a merge", async () => {
  const app = load();
  app.run("saved.plan = { day: '2026-12-21', unseenAtStart: 400, freshCardsAtStart: 10 }");
  const left = () => app.run("saved.plan.unseenAtStart - unseenQuestions().length");
  const before = left();
  await app.click({ act: "reserve-final" });
  assert.equal(left(), before);
  app.run("var kept = JSON.parse(JSON.stringify(saved)); ask = async () => true");
  await app.click({ act: "release-final" });
  assert.equal(left(), before);
  assert.equal(app.run("saved.reserve.ids.length"), 0);
  app.run("saved.reserve.at = kept.reserve.at + 1000");
  assert.equal(app.run("mergeProgress(saved, kept).reserve.ids.length"), 0, "a newer release wins");
  assert.equal(app.run("mergeProgress(kept, saved).reserve.ids.length"), 0);
  app.run("kept.reserve.at += 5000");
  assert.equal(app.run("mergeProgress(saved, kept).reserve.ids.length"), 51, "a newer hold wins");
  assert.deepEqual(app.json("sanitizeReserve({ at: 5, ids: ['nope', QUESTIONS[0].id, QUESTIONS[0].id], caseId: 'nope' })"), { at: 5, ids: [app.run("QUESTIONS[0].id")], caseId: "" });
  for (const bad of ["null", "[]", "{ at: 'x', ids: [QUESTIONS[0].id] }", "{ at: 5, ids: 'x' }"]) assert.equal(app.run(`sanitizeReserve(${bad}).ids.length`), 0);
});

/* ---------- follow-up after a miss ---------- */

const missFirst = `{ const q = S.practice.queue[S.practice.idx]; S.practice.picked = q.type === 'single' ? [q.options.findIndex((o, i) => !q.answer.includes(i))] : [...q.options.keys()].reverse(); }`;

test("a miss in Practice brings a different question on the same topic next, once", async () => {
  const app = load();
  app.run("setMode('practice')");
  // a question with a close partner, and that partner already waiting at the end of the set
  app.run(`var q0 = QUESTIONS.find(q => q.type === 'single' && followUpFor(q, { queue: [q], idx: 0 })); var f0 = followUpFor(q0, { queue: [q0], idx: 0 });
    var others = QUESTIONS.filter(q => q !== q0 && q !== f0).slice(0, 3);
    S.practice.queue = [q0, ...others, f0]; S.practice.idx = 0; S.practice.submitted = false; ${missFirst}`);
  await app.click({ act: "submit" });
  assert.deepEqual(app.json("S.practice.queue.map(q => q.id)"), app.json("[q0, f0, ...others].map(q => q.id)"), "moved up, not repeated");
  assert.match(app.run("practiceView()"), /Next: a different question on the same topic/);
  app.run("advance()");
  assert.match(app.run("practiceView()"), new RegExp(`same topic as ${app.run("q0.id")}`));
  const n = app.run("S.practice.queue.length");
  app.run(missFirst);
  await app.click({ act: "submit" });
  assert.equal(app.run("S.practice.queue.length"), n, "a missed follow-up gets no follow-up of its own");
  assert.doesNotMatch(app.run("practiceView()"), /Next: a different question/);
});

test("follow-ups: none after a right answer, never a held or already asked question, null when nothing is close", async () => {
  const app = load();
  app.run("setMode('practice'); var q0 = QUESTIONS.find(q => q.type === 'single' && followUpFor(q, { queue: [q], idx: 0 })); S.practice.queue = [q0]; S.practice.idx = 0; S.practice.picked = q0.answer.slice()");
  await app.click({ act: "submit" });
  assert.equal(app.run("S.practice.queue.length"), 1);
  app.run("var f = followUpFor(q0, { queue: [q0], idx: 0 }); saved.reserve = { at: 1, ids: [f.id], caseId: '' }");
  assert.notEqual(app.run("(followUpFor(q0, { queue: [q0], idx: 0 }) || {}).id"), app.run("f.id"));
  app.run("saved.reserve = { at: 0, ids: [], caseId: '' }");
  assert.notEqual(app.run("(followUpFor(q0, { queue: [f, q0], idx: 1 }) || {}).id"), app.run("f.id"));
  assert.equal(app.run("followUpFor(q0, { queue: QUESTIONS.slice(), idx: QUESTIONS.length - 1 })"), null);
});

test("a drill miss brings the follow-up next and the missed question back at the end", async () => {
  const app = load();
  app.run("var q0 = QUESTIONS.find(q => q.type === 'single' && followUpFor(q, { queue: [q], idx: 0 })); var o = QUESTIONS.find(q => q !== q0 && q !== followUpFor(q0, { queue: [q0], idx: 0 }))");
  app.run("recordAnswer(q0.id, [], false); recordAnswer(o.id, [], false); for (const q of [q0, o]) saved.questions[q.id].due = 1; startDrill(); S.drill.queue = [q0, o]; S.drill.picked = [q0.options.findIndex((x, i) => !q0.answer.includes(i))]");
  await app.click({ act: "submit" });
  const ids = app.json("S.drill.queue.map(q => q.id)");
  assert.equal(ids.length, 4);
  assert.equal(app.run(`S.drill.follow[${JSON.stringify(ids[1])}]`), ids[0]);
  assert.equal(ids[3], ids[0]);
});

/* ---------- glossary ---------- */

test("glossary: words show with the answer, never before it or in an exam, and Study lists and finds them", async () => {
  const app = load();
  assert.ok(app.run("GLOSSARY.length") > 50);
  app.run("setMode('practice'); var q0 = QUESTIONS.find(q => q.type === 'single' && wordsIn(q).length); S.practice.queue = [q0]; S.practice.idx = 0; S.practice.picked = q0.answer.slice()");
  assert.doesNotMatch(app.run("practiceView()"), /class="gloss"/);
  await app.click({ act: "submit" });
  assert.match(app.run("practiceView()"), /<details class="gloss"><summary>/);
  assert.match(app.run("reviewDetails([{ q: q0, picked: [] }])"), /class="gloss"/);
  app.run("startExam()");
  assert.doesNotMatch(app.html(), /class="gloss"/);
  const study = load();
  study.run("setMode('study')");
  assert.match(study.html(), /id="glossary"/);
  await study.input("studySearch", "groundedness");
  assert.match(study.run("studyView()"), /In plain English/);
});

test("glossary: terms match whole words only", () => {
  const app = load();
  const hit = text => app.json(`wordsIn({ stem: ${JSON.stringify(text)}, options: [], explanation: '' }).map(g => g.term)`);
  assert.ok(hit("Use RAG here.").some(t => /RAG/.test(t)));
  assert.ok(!hit("Drag the fragment.").some(t => /RAG/.test(t)));
});

/* ---------- "Which service?" drill ---------- */

test("which service: a miss shows every rule, comes back in the missed set, and saves nothing", async () => {
  const app = load();
  assert.ok(app.run("PAIRS.length") >= 20);
  app.run("setMode('study')");
  assert.match(app.html(), /data-mode="pairs"/);
  await app.click({ act: "go", mode: "pairs" });
  assert.match(app.html(), /Start a mixed set/);
  const before = app.json("saved");
  await app.click({ act: "pairs-start" });
  assert.equal(app.run("S.pairs.queue.length"), 10);
  assert.doesNotMatch(app.html(), /opt-why|Correct answer/, "no hint before the pick");
  app.run("nextPair()");
  assert.equal(app.run("S.pairs.idx"), 0, "no skip without an answer");
  const wrong = app.run("(S.pairs.queue[0].answer[0] + 1) % S.pairs.queue[0].options.length");
  await app.click({ act: "pair-pick", i: String(wrong) });
  await app.click({ act: "pair-pick", i: String(app.run("S.pairs.queue[0].answer[0]")) });
  assert.equal(app.run("S.pairs.picked"), wrong, "the first pick counts");
  assert.match(app.html(), /Not correct/);
  assert.equal((app.html().match(/class="opt-why"/g) || []).length, app.run("S.pairs.queue[0].options.length"));
  await app.click({ act: "pairs-next" });
  for (let i = 1; i < 10; i++) app.run("pickPair(S.pairs.queue[S.pairs.idx].answer[0]); nextPair()");
  assert.match(app.html(), /9 of 10 correct/);
  assert.deepEqual(app.json("saved"), before, "nothing is saved");
  const missed = app.json("S.pairs.missed.map(q => q.id)");
  await app.click({ act: "pairs-again" });
  assert.deepEqual(app.json("S.pairs.queue.map(q => q.id)"), missed);
  await app.click({ act: "pairs-end" });
  await app.click({ act: "pairs-start", group: "0" });
  assert.ok(app.json("S.pairs.queue").every(q => q.group === 0));
});

test("which service: number keys pick, Enter goes on, a focused button keeps its own Enter", () => {
  const app = load();
  app.run("startPairs(PAIR_ITEMS)");
  const key = (k, tag) => app.run(`pairKey({ key: '${k}', target: ${tag ? `{ tagName: '${tag}' }` : null}, preventDefault() {} })`);
  key("Enter"); key("9");
  assert.equal(app.run("S.pairs.picked"), null);
  key("2");
  assert.equal(app.run("S.pairs.picked"), 1);
  key("Enter", "BUTTON");
  assert.equal(app.run("S.pairs.idx"), 0);
  key("Enter");
  assert.equal(app.run("S.pairs.idx"), 1);
});

test("which service: the build stops on a group with an option that is never the answer", () => {
  const root = makeFixtureRoot("x");
  try {
    const f = path.join(root, "exams", "x", "pairs.json");
    writeFileSync(f, JSON.stringify([{ title: "T", source: "https://learn.microsoft.com/x", options: [{ name: "A", use: "a" }, { name: "B", use: "b" }], cases: [{ ask: "?", answer: 0 }] }]));
    const r = runEngine("build-quiz.mjs", ["--exam", "x"], root);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr + r.stdout, /"B" is never the answer/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

/* ---------- fix the code ---------- */

test("fix the code: the Study card opens only those questions, and the chip combines and clears", async () => {
  const app = load();
  const n = app.run("FIX_COUNT");
  assert.ok(n >= 20);
  app.run("S.mode = 'study'; render()");
  assert.match(app.html(), /data-act="fix-drill"/);
  await app.click({ act: "fix-drill" });
  assert.equal(app.run("S.mode"), "practice");
  assert.ok(app.run("S.practice.queue.every(q => q.fix && q.code)"));
  assert.match(app.run("practiceView()"), new RegExp(`data-act="fix"\\s+aria-pressed="true">Fix the code \\(${n}\\)`));
  await app.click({ act: "clear-filters" });
  assert.equal(app.run("S.filters.fix"), false);
});

/* ---------- plain English ---------- */

test("plain English: every question has a note, shown above the explanation after an answer and never before", () => {
  const app = load();
  assert.deepEqual(app.json("ALL_QUESTIONS.filter(q => !q.plain).map(q => q.id)"), []);
  app.run("S.mode = 'practice'; ensurePractice(); render()");
  assert.doesNotMatch(app.html(), /In plain English/);
  app.run("S.practice.picked = currentQuestion().answer.slice(); submitAnswer(); render()");
  const html = app.html(), q = app.json("(({ plain, explanation }) => [esc(plain), esc(explanation)])(currentQuestion())");
  assert.ok(html.indexOf(q[0]) > 0 && html.indexOf(q[0]) < html.indexOf(q[1]));
  assert.match(app.run("reviewDetails([{ q: CASE_QUESTIONS[0], picked: [] }])"), /In plain English/);
});

test("plain English: the build stops on a note for an unknown question or a long one", () => {
  const root = makeFixtureRoot("x");
  try {
    const f = path.join(root, "exams", "x", "plain.json");
    const build = notes => { writeFileSync(f, JSON.stringify(notes)); const r = runEngine("build-quiz.mjs", ["--exam", "x"], root); return [r.status, r.stderr + r.stdout]; };
    let [status, out] = build({ "NOPE-1": "Text." });
    assert.notEqual(status, 0);
    assert.match(out, /plain\.json: NOPE-1 is not a question/);
    const id = JSON.parse(readFileSync(path.join(root, "exams", "x", "generated", "questions.json"), "utf8")).questions[0].id;
    [status, out] = build({ [id]: "word ".repeat(46) });
    assert.notEqual(status, 0);
    assert.match(out, /is over 45 words/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

/* ---------- reviews fitted to the exam date ---------- */

test("exam fit: a review on or after exam day moves into the ten days before it, the stored date stays", () => {
  const app = load();
  const day = n => `fromToday(${n})`;
  const at = (id, due, answered) => app.run(`daysUntil(dueAt(${JSON.stringify(id)}, { due: ${due}, lastAnswered: ${answered}, attempts: 1 }))`);
  assert.equal(at("A", day(21), day(0)), 21, "no exam date: nothing moves");
  app.run("saved.plan.examDate = todayKey(new Date(fromToday(20)))");
  assert.equal(at("A", day(19), day(0)), 19, "the day before the exam is still a review day");
  const moved = Array.from({ length: 200 }, (_, i) => at("Q-" + i, day(21), day(0)));
  assert.ok(moved.every(n => n >= 10 && n <= 19), "always one to ten days before");
  assert.equal(new Set(moved).size, 10, "spread over all ten days");
  assert.ok(at("A", day(20), day(0)) < 20, "exam day itself is too late");
  assert.equal(at("A", day(33), day(12)), 33, "answered inside the last ten days: it had its last review");
  app.run("saved.plan.examDate = todayKey(new Date(fromToday(-1)))");
  assert.equal(at("A", day(21), day(0)), 21, "a past exam date moves nothing");
  // Every place that counts reviews uses the moved date.
  app.run("saved.plan.examDate = todayKey(new Date(fromToday(1))); saved.questions = {}; const r0 = { box: 4, due: fromToday(5), attempts: 1, wrongs: 0, lastPicked: [], lastAnswered: fromToday(-16), note: '' }; QUESTIONS.slice(0, 12).forEach(q => { saved.questions[q.id] = { ...r0 }; }); saved.cards = { [CARDS[0].id]: { box: 4, due: fromToday(5), attempts: 1, wrongs: 0, lastAnswered: fromToday(-16) } }");
  assert.equal(app.run("drillDue().length"), 12);
  assert.equal(app.run("cardStats('all').due"), 1);
  assert.equal(app.run("cardPool('all', true).length"), 1);
  assert.equal(app.run("reviewForecast().days[0].q"), 12);
  assert.equal(app.run("reviewForecast().days[0].c"), 1);
  assert.equal(app.run("saved.questions[QUESTIONS[0].id].due"), app.run("fromToday(5)"), "stored date unchanged");
  assert.match(app.run("forecastPanel()"), /last 10 days before it/);
});

/* ---------- listen ---------- */

test("listen: reads the front, then the answer, then the next card; pause, next, leaving and the end all stop the voice", async () => {
  const said = [];
  let cancels = 0;
  const app = load({}, { speech: { speechSynthesis: { speak: u => said.push(u), cancel: () => { cancels++; } }, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } } } });
  app.run("globalThis.timers = []; setTimeout = (fn, ms) => { timers.push([fn, ms]); return timers.length; }; openRecallHome(); S.recallSection = CARD_SECTIONS[0].id; render()");
  assert.match(app.html(), /data-act="listen-start">Listen \(\d+\)/);
  const before = app.run("JSON.stringify(saved)");
  await app.click({ act: "listen-start" });
  assert.equal(app.run("S.listen.back"), false);
  assert.doesNotMatch(said.map(u => u.text).join(""), /[*`]/, "no markdown is read out");
  assert.doesNotMatch(app.html(), /<h3>Answer<\/h3>/, "the answer stays hidden while you think");
  const fire = ms => { said.at(-1).onend(); const t = app.run("timers.at(-1)[1]"); assert.equal(t, ms); app.run("timers.at(-1)[0]()"); };
  fire(5000);
  assert.equal(app.run("S.listen.back"), true);
  assert.match(app.html(), /<h3>Answer<\/h3>/);
  fire(2000);
  assert.deepEqual(app.json("[S.listen.idx, S.listen.back]"), [1, false]);
  const late = said.at(-1), timers = app.run("timers.length");
  await app.click({ act: "listen-pause" });
  late.onend();
  assert.equal(app.run("timers.length"), timers, "a late event after Pause does nothing");
  await app.click({ act: "listen-pause" });
  assert.equal(app.run("S.listen.paused"), false);
  said.at(-1).onerror();
  assert.equal(app.run("S.listen.paused"), true, "a voice error pauses instead of racing through the cards");
  assert.match(app.html(), /Select Resume to try again/);
  await app.click({ act: "listen-next" });
  assert.deepEqual(app.json("[S.listen.idx, S.listen.paused]"), [2, false]);
  app.run("S.listen.idx = S.listen.queue.length - 1; S.listen.back = true; listenStep()");
  assert.match(app.html(), /You heard all/);
  await app.click({ act: "listen-start" });
  const c = cancels;
  app.run("setMode('progress')");
  assert.equal(app.run("S.listen"), null);
  assert.ok(cancels > c);
  assert.equal(app.run("JSON.stringify(saved)"), before, "nothing is graded or saved");
});

test("listen: the button is hidden without speech support", () => {
  const app = load();
  app.run("openRecallHome()");
  assert.doesNotMatch(app.html(), /listen-start/);
});

/* ---------- stars on case questions ---------- */

test("stars on case questions survive a reload, build a set and export", async () => {
  const app = load();
  const id = app.run("CASE_QUESTIONS[0].id");
  await app.click({ act: "star", q: id });
  const again = load(Object.fromEntries(app.store));
  assert.deepEqual(Object.keys(again.json("saved.stars")), [id]);
  await again.click({ act: "starred" });
  assert.deepEqual(again.json("S.practice.queue.map(q => q.id)"), [id]);
  assert.match(again.html(), /Starred \(1\)/);
  again.run("download = (name, body) => { globalThis.__out = body; }");
  await again.click({ act: "export-starred" });
  assert.match(again.run("globalThis.__out"), new RegExp(`## Case studies[\\s\\S]*### ${id}`));
  assert.doesNotMatch(again.run("globalThis.__out"), /undefined/);
});
