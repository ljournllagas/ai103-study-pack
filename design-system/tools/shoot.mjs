/* Headless Chrome screenshots for the AI-103 Study Desk.
   No dependencies: talks to Chrome over the DevTools protocol with Node's WebSocket.
   Usage: node shoot.mjs http://localhost:4173/quiz.html outDir */
import { spawn } from "node:child_process";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const PAGE_URL = process.argv[2] || "http://localhost:4173/quiz.html";
const OUT = process.argv[3] || path.join(process.cwd(), "shots");
const ORIGIN = new globalThis.URL(PAGE_URL).origin;
const CHROME = process.env.CHROME || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
].find(p => existsSync(p));
if (!CHROME) throw new Error("Chrome or Edge not found");

const profile = path.join(os.tmpdir(), "ai103-shoot-profile");
await rm(profile, { recursive: true, force: true }).catch(() => {});
await mkdir(OUT, { recursive: true });

const port = 9333;
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--disable-extensions", "--disable-background-networking",
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"
], { stdio: "ignore" });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let pageInfo;
for (let i = 0; i < 100; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    pageInfo = list.find(t => t.type === "page");
    if (pageInfo) break;
  } catch {}
  await sleep(100);
}
if (!pageInfo) throw new Error("Chrome did not start a page");

const ws = new WebSocket(pageInfo.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

const evaluate = async script => {
  const r = await send("Runtime.evaluate", { expression: script, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

await send("Page.enable");
await send("Runtime.enable");

const ready = async () => {
  for (let i = 0; i < 100; i++) {
    if (await evaluate("document.readyState") === "complete") return;
    await sleep(100);
  }
};
const load = async url => {
  const u = url + (url.includes("?") ? "&" : "?") + "t=" + Date.now() + Math.random().toString(36).slice(2);
  await send("Page.navigate", { url: u });
  for (let i = 0; i < 100; i++) {
    const st = await evaluate("document.readyState + '|' + location.search");
    if (st.startsWith("complete") && st.includes("t=")) break;
    await sleep(100);
  }
  await sleep(250);
};
const setViewport = (width, height) => send("Emulation.setDeviceMetricsOverride", {
  width, height, deviceScaleFactor: 1, mobile: false
});

const shot = async (name, fullPage = true) => {
  let clip;
  if (fullPage) {
    // Sticky elements paint at their pinned position in a full-page capture and duplicate the header.
    await evaluate("document.querySelectorAll('.topbar,.casenav,.stickybar').forEach(e => e.style.position = 'static')").catch(() => {});
    const m = await send("Page.getLayoutMetrics");
    const s = m.cssContentSize;
    clip = { x: 0, y: 0, width: Math.ceil(s.width), height: Math.ceil(s.height), scale: 1 };
  }
  const png = await send("Page.captureScreenshot", {
    format: "png", captureBeyondViewport: fullPage, ...(clip ? { clip } : {})
  });
  await writeFile(path.join(OUT, name), Buffer.from(png.data, "base64"));
};

const setTheme = async theme => {
  await evaluate(`localStorage.setItem('ai103.prefs.v1', JSON.stringify({v:1,theme:'${theme}',text:'normal'}));`);
  await load(PAGE_URL);
};

const views = [
  ["home", "setMode('progress')"],
  ["practice", "setMode('practice')"],
  ["practice-feedback", "setMode('practice'); S.practice.queue = [QUESTIONS.find(q => !q.type || q.type === 'single')]; S.practice.idx = 0; S.practice.picked = [0]; submitAnswer()"],
  ["exam", "setMode('exam')"],
  ["exam-question", "setMode('exam'); startExam()"],
  ["exam-grid", "setMode('exam'); startExam(); S.exam.view='grid'; render()"],
  ["exam-results", "setMode('exam'); startExam(); finishExam()"],
  ["case", "setMode('case')"],
  ["case-scored", "setMode('case'); S.caseScored[CASES[0].id] = true; render()"],
  ["drill", "setMode('drill')"],
  ["drill-question", "setMode('drill'); saved.questions[QUESTIONS[0].id] = { attempts: 2, wrongs: 1, box: 0, due: 0, lastCorrect: false, lastAnswered: Date.now(), lastPicked: [], note: '' }; startDrill()"],
  ["recall", "setMode('recall')"],
  ["cheat", "setMode('cheat')"],
  ["study", "setMode('study')"],
  ["study-chapter", "setMode('study'); S.study = '02-foundry-platform'; render()"],
  ["settings", "setMode('progress'); document.querySelector('#settingsBtn').click()"]
];

for (const [w, h, tag] of [[1440, 900, "1440"], [1280, 800, "1280"], [1024, 768, "1024"], [768, 900, "768"], [390, 844, "390"], [360, 780, "360"], [320, 760, "320"]]) {
  const capture = ["1440", "390", "320"].includes(tag);
  await setViewport(w, h);
  for (const theme of ["dark", "light"]) {
    for (const [name, action] of views) {
      await send("Page.navigate", { url: ORIGIN + "/icon.svg" });
      await sleep(120);
      await evaluate("localStorage.clear();");
      await load(PAGE_URL);
      await setTheme(theme);
      await evaluate(action);
      await sleep(180);
      const ov = await evaluate(`({ w: innerWidth, sw: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
        navW: document.querySelector('.topnav')?.clientWidth || 0, navSW: document.querySelector('.topnav')?.scrollWidth || 0 })`);
      if (ov.sw > ov.w || ov.navSW > ov.navW) console.log("OVERFLOW", tag, theme, name, ov);
      if (capture && ["practice-feedback", "exam-question", "settings", "case"].includes(name)) await shot(`${tag}-${theme}-${name}-viewport.png`, false);
      if (capture) await shot(`${tag}-${theme}-${name}.png`);
    }
  }
}

await send("Browser.close").catch(() => {});
chrome.kill();
console.log("saved", OUT);
