// Lists cited pages (and the exam's study guide) whose "Last updated on" date — or, with the text-hash adapter, page text —
// moved since the baseline in page-dates.json, so the chapters and questions built on them can be re-checked.
// `--save` rewrites the baseline from the live pages.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runScript } from "./exam.mjs";

export const lastUpdated = html => (html.replace(/<[^>]+>/g, " ").match(/Last updated on\s+(\d{4}-\d{2}-\d{2})/) || [])[1] || null;

/** The text-hash adapter's reading: SHA-256 of the <main> text (the whole body if none), without markup, scripts or extra whitespace. */
export function textHash(html) {
  const part = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i) || [, html])[1];
  const text = part.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return "sha256:" + createHash("sha256").update(text).digest("hex");
}

const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v));
const isHash = v => /^sha256:[0-9a-f]{64}$/.test(String(v));
const judged = v => isDate(v) || isHash(v) || v === "HTTP 404";   // anything else is a transient failure that says nothing about the page

/** Moved or missing pages since the baseline; a page this run could not read keeps its previous entry.
 *  With "text-hash", hash baselines are compared too, and any change to one is `{ kind: "hash" }`. */
export function pageChanges(base, now, prev = {}, adapter = "learn-date") {
  const out = {};
  for (const url of Object.keys(base).sort()) {
    const hash = adapter === "text-hash" && isHash(base[url]);
    if (!(isDate(base[url]) || hash) || !(url in now)) continue;   // a page no longer cited is not re-checked
    if (judged(now[url])) { if (now[url] !== base[url]) out[url] = hash ? { kind: "hash" } : { was: base[url], now: now[url] }; }
    else if (prev[url]) out[url] = prev[url];
  }
  return out;
}

/** Every page to check: the cited sources plus the exam's study guide. */
export const pagesToCheck = (data, outline) =>
  [...new Set([...data.questions, ...data.cases.flatMap(c => c.questions)].map(q => q.source).concat(outline ? [outline.url] : []))].sort();

/** The baseline with the study guide's last-known date filled in when page-dates.json has no entry for it yet. */
export const seedBaseline = (base, outline) => outline && !(outline.url in base) ? { [outline.url]: outline.lastUpdated, ...base } : base;

/** The baseline `--save` writes: a failed read keeps the page's old value, or leaves it out. */
export function nextBaseline(base, now) {
  const out = {};
  for (const url of Object.keys(now).sort()) {
    if (judged(now[url])) out[url] = now[url];
    else if (base[url] !== undefined) out[url] = base[url];
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runScript(async exam => {
  const { dir } = exam;
  const file = path.join(dir, "page-dates.json");
  const data = JSON.parse(await readFile(path.join(exam.generatedDir, "questions.json"), "utf8"));
  const urls = pagesToCheck(data, exam.outline);
  const base = seedBaseline(await readFile(file, "utf8").then(JSON.parse, () => ({})), exam.outline);
  const { adapter } = exam.source;
  // a page keeps the reading its baseline has (the seeded study-guide date stays a date); a new page gets the exam's adapter
  const read = url => isHash(base[url]) || (base[url] === undefined && adapter === "text-hash") ? textHash : lastUpdated;

  const now = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const getPage = async url => {
    let res;
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
      if (res.status !== 429) return res;
      await sleep(1500 * (attempt + 1));
    }
    return res;
  };
  for (let i = 0; i < urls.length; i += 8) {
    await Promise.all(urls.slice(i, i + 8).map(async url => {
      const res = await getPage(url);
      now[url] = res.status === 200 ? read(url)(await res.text()) : `HTTP ${res.status}`;
    }));
    if (i + 8 < urls.length) await sleep(600);   // keep the burst under Learn's rate limit
  }

  const changed = urls.filter(u => base[u] !== undefined && judged(now[u]) && base[u] !== now[u]);
  const fresh = urls.filter(u => base[u] === undefined);
  console.log(`checked ${urls.length} pages against a baseline of ${Object.keys(base).length}`);
  for (const u of changed) console.log(` - CHANGED ${base[u]} -> ${now[u]}  ${u}`);
  if (fresh.length) console.log(` ${fresh.length} page(s) not in the baseline yet (run with --save)`);
  const none = urls.filter(u => !now[u] || String(now[u]).startsWith("HTTP"));
  for (const u of none) console.log(` - no date read (${now[u]})  ${u}`);
  if (none.length) console.log(` - coverage incomplete: ${none.length} page(s) could not be read; their baselines are unchanged`);

  const changesFile = path.join(dir, "page-changes.json");
  if (process.argv.includes("--save")) {
    const saved = nextBaseline(base, now);
    await writeFile(file, JSON.stringify(saved, null, 2) + "\n");
    await writeFile(changesFile, "{}\n");
    console.log(`baseline saved: ${Object.keys(saved).length} pages; page-changes.json cleared`);
  } else {
    const prev = await readFile(changesFile, "utf8").then(JSON.parse, () => ({}));
    const list = pageChanges(base, now, prev, adapter);
    await writeFile(changesFile, JSON.stringify(list, null, 2) + "\n");
    for (const [u, c] of Object.entries(list)) console.log(` - RE-CHECK ${c.kind === "hash" ? "page text changed" : `${c.was} -> ${c.now}`}  ${u}`);
    console.log(`page-changes.json: ${Object.keys(list).length} page(s); rebuild to show the badge`);
  }
  process.exit(changed.length ? 1 : 0);   // an unread page (429, offline) is a warning, not a source change
});
