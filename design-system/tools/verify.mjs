/* Verification probes for the AI-103 Study Desk redesign: reduced motion, forced colours,
   print, 200% zoom reflow, target sizes, and focus visibility. No dependencies. */
import { spawn } from "node:child_process";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const PAGE_URL = process.argv[2] || "http://localhost:4173/quiz.html";
const OUT = process.argv[3] || path.join(process.cwd(), "verify");
const ORIGIN = new globalThis.URL(PAGE_URL).origin;
const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
].find(p => existsSync(p));
if (!CHROME) throw new Error("Chrome or Edge not found");
await mkdir(OUT, { recursive: true });

const profile = path.join(os.tmpdir(), "ai103-verify-profile");
await rm(profile, { recursive: true, force: true }).catch(() => {});
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--disable-extensions", "--disable-background-networking",
  "--remote-debugging-port=9444", `--user-data-dir=${profile}`, "about:blank"
], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let info;
for (let i = 0; i < 100; i++) {
  try {
    const list = await (await fetch("http://127.0.0.1:9444/json")).json();
    info = list.find(t => t.type === "page");
    if (info) break;
  } catch {}
  await sleep(100);
}
const ws = new WebSocket(info.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
  }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const i = ++id;
  pending.set(i, { resolve, reject });
  ws.send(JSON.stringify({ id: i, method, params }));
});
const evalJs = async expression => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

await send("Page.enable");
await send("Runtime.enable");
const waitLoad = async () => {
  for (let i = 0; i < 100; i++) {
    if (await evalJs("document.readyState") === "complete") return;
    await sleep(100);
  }
};
const load = async () => {
  await send("Page.navigate", { url: PAGE_URL + (PAGE_URL.includes("?") ? "&" : "?") + "t=" + Date.now() });
  await waitLoad();
  await sleep(250);
};
const setViewport = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
const media = features => send("Emulation.setEmulatedMedia", { features });
const screenshot = async name => {
  const png = await send("Page.captureScreenshot", { format: "png" });
  await writeFile(path.join(OUT, name), Buffer.from(png.data, "base64"));
};

const report = {};

await setViewport(1440, 900);
await send("Page.navigate", { url: ORIGIN + "/icon.svg" });
await sleep(150);
await evalJs("localStorage.clear()");
await load();
await evalJs("localStorage.setItem('ai103.prefs.v1', JSON.stringify({v:1,theme:'dark',text:'normal'}))");
await load();

// Reduced motion
await media([{ name: "prefers-reduced-motion", value: "reduce" }]);
report.reducedMotion = await evalJs(`(() => {
  const p = document.querySelector('.progress > span');
  const s = getComputedStyle(p);
  return { transitionDuration: s.transitionDuration, animationDuration: s.animationDuration };
})()`);

// Forced colours
await media([{ name: "forced-colors", value: "active" }]);
await evalJs("setMode('practice')");
report.forcedColors = await evalJs(`(() => {
  const opt = document.querySelector('.option');
  const b = document.querySelector('.btn');
  const chip = document.querySelector('.chip');
  return {
    optionBorder: opt ? getComputedStyle(opt).borderTopStyle + ' ' + getComputedStyle(opt).borderTopWidth : null,
    buttonBorder: b ? getComputedStyle(b).borderTopStyle + ' ' + getComputedStyle(b).borderTopWidth : null,
    chipBorder: chip ? getComputedStyle(chip).borderTopStyle : null,
    focus: getComputedStyle(document.querySelector('.btn')).outlineWidth
  };
})()`);
await screenshot("forced-colors-practice.png");
await media([]);

// 200% zoom / 720 CSS px reflow; also 320 reflow
for (const [w, h, name] of [[720, 900, "zoom200"], [320, 760, "w320"]]) {
  await setViewport(w, h);
  const pages = [];
  for (const mode of ["progress", "practice", "exam", "case", "study", "cheat", "recall", "drill"]) {
    await evalJs(`setMode('${mode}')`);
    const m = await evalJs(`({ mode: S.mode, w: innerWidth, sw: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight })`);
    if (m.sw > m.w) pages.push(m);
  }
  report[name] = { width: w, overflows: pages };
}

// 320px first-screen positions: is the next action visible without scrolling?
await setViewport(320, 760);
report.firstScreen = await evalJs(`(() => {
  const top = el => el ? Math.round(el.getBoundingClientRect().top + scrollY) : null;
  setMode('progress');
  const home = { hero: top(document.querySelector('.nextup')), action: top(document.querySelector('.nextup .btn')) };
  setMode('practice');
  const practice = { question: top(document.querySelector('#qHeading')), submit: top(document.querySelector('[data-act="submit"]')), filters: top(document.querySelector('#filterToggle')) };
  setMode('case');
  const cs = { scenario: top(document.querySelector('#caseScenario')), navigator: top(document.querySelector('.casenav')), score: top(document.querySelector('[data-act="score-case"]')), q5: top(document.querySelector('#case-q-4')) };
  setMode('recall');
  const recall = { start: top(document.querySelector('[data-act="start-recall"]')), sections: top(document.querySelector('.panel')) };
  setMode('drill');
  const drill = { action: top(document.querySelector('.nextup .btn')), duePanel: top(document.querySelector('.panel')) };
  setMode('case'); S.caseScored[CASES[0].id] = true; render();
  const scored = { retry: top(document.querySelector('[data-act="retry-case"]')), next: top(document.querySelector('[data-act="next-case"]')) };
  return { home, practice, case: cs, recall, drill, scored };
})()`);

// Target sizes at 320, per surface (including feedback and the exam map)
await setViewport(320, 760);
report.targetsByMode = {};
for (const [name, action] of [
  ["home", "setMode('progress')"],
  ["practice", "setMode('practice')"],
  ["feedback", "setMode('practice'); S.practice.queue = [QUESTIONS.find(q => !q.type || q.type === 'single')]; S.practice.idx = 0; S.practice.picked = [0]; submitAnswer()"],
  ["exam", "S.exam = null; setMode('exam'); startExam(); S.exam.view='grid'; render()"],
  ["case", "S.exam = null; clearExamSnapshot(); setMode('case')"],
  ["study", "setMode('study')"],
  ["cheat", "setMode('cheat')"],
  ["drill", "setMode('drill')"],
  ["recall", "setMode('recall')"]
]) {
  await evalJs(action);
  report.targetsByMode[name] = await evalJs(`(() => {
    const small = [];
    for (const el of document.querySelectorAll('button, .chip, input, select, textarea, a[href], summary')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.height < 24 || r.width < 24) small.push({ tag: el.tagName, text: (el.textContent || el.value || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) });
    }
    return small;
  })()`);
}

// Focus ring: a real Tab keypress, not programmatic focus.
await evalJs("document.activeElement && document.activeElement.blur(); document.body.focus()");
for (let i = 0; i < 2; i++) {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
}
report.focus = await evalJs(`(() => {
  const b = document.activeElement;
  if (!b) return null;
  const s = getComputedStyle(b);
  return { tag: b.tagName, text: (b.textContent || '').trim().slice(0, 30), matchesVisible: b.matches(':focus-visible'), outlineWidth: s.outlineWidth, outlineStyle: s.outlineStyle, outlineColor: s.outlineColor, outlineOffset: s.outlineOffset };
})()`);

// Print media: controls gone, content still present.
await send("Emulation.setEmulatedMedia", { media: "print" });
await evalJs("setMode('practice'); S.practice.queue = [QUESTIONS.find(q => q.type !== 'order' && q.type !== 'rows' && q.type !== 'multi')]; S.practice.idx = 0; S.practice.picked = [0]; submitAnswer()");
report.print = await evalJs(`(() => {
  const vis = sel => { const e = document.querySelector(sel); return e ? getComputedStyle(e).display : 'absent'; };
  return { topbar: vis('.topbar'), filters: vis('.filterbar'), actionbar: vis('.actionbar'), question: vis('#qHeading'), feedback: vis('#fbHeading'), bodyText: document.body.innerText.includes('Correct answer') || document.body.innerText.includes('Incorrect') };
})()`);
await setViewport(1280, 900);
await screenshot("print-practice.png");
await send("Emulation.setEmulatedMedia", { media: "screen" });

// Print PDFs
for (const [name, action] of [
  ["print-home", "setMode('progress')"],
  ["print-practice", "setMode('practice'); S.practice.picked=[0]; submitAnswer()"],
  ["print-results", "setMode('exam'); startExam(); finishExam()"]
]) {
  await evalJs(action);
  await sleep(200);
  const pdf = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: false });
  await writeFile(path.join(OUT, name + ".pdf"), Buffer.from(pdf.data, "base64"));
}

console.log(JSON.stringify(report, null, 2));
await send("Browser.close").catch(() => {});
chrome.kill();
