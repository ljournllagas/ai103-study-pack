// Run after a build: node --test practice/app.test.mjs
// Loads the script inlined in quiz.html into node:vm with a stubbed DOM and localStorage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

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

export { load };
