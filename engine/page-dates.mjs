// Lists cited Microsoft Learn pages whose "Last updated on" date moved since the baseline in page-dates.json,
// so the chapters and questions built on them can be re-checked. `--save` rewrites the baseline from the live pages.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runScript } from "./exam.mjs";

export const lastUpdated = html => (html.replace(/<[^>]+>/g, " ").match(/Last updated on\s+(\d{4}-\d{2}-\d{2})/) || [])[1] || null;

const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v));
const judged = v => isDate(v) || v === "HTTP 404";   // anything else is a transient failure that says nothing about the page

/** Moved or missing pages since the baseline; a page this run could not read keeps its previous entry. */
export function pageChanges(base, now, prev = {}) {
  const out = {};
  for (const url of Object.keys(base).sort()) {
    if (!isDate(base[url]) || !(url in now)) continue;   // a page no longer cited is not re-checked
    if (judged(now[url])) { if (now[url] !== base[url]) out[url] = { was: base[url], now: now[url] }; }
    else if (prev[url]) out[url] = prev[url];
  }
  return out;
}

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
  const urls = [...new Set([...data.questions, ...data.cases.flatMap(c => c.questions)].map(q => q.source))].sort();
  const base = await readFile(file, "utf8").then(JSON.parse, () => ({}));

  const now = {};
  for (let i = 0; i < urls.length; i += 8) {
    await Promise.all(urls.slice(i, i + 8).map(async url => {
      const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
      now[url] = res.status === 200 ? lastUpdated(await res.text()) : `HTTP ${res.status}`;
    }));
  }

  const changed = urls.filter(u => base[u] !== undefined && base[u] !== now[u]);
  const fresh = urls.filter(u => base[u] === undefined);
  console.log(`checked ${urls.length} pages against a baseline of ${Object.keys(base).length}`);
  for (const u of changed) console.log(` - CHANGED ${base[u]} -> ${now[u]}  ${u}`);
  if (fresh.length) console.log(` ${fresh.length} page(s) not in the baseline yet (run with --save)`);
  const none = urls.filter(u => !now[u] || String(now[u]).startsWith("HTTP"));
  for (const u of none) console.log(` - no date read (${now[u]})  ${u}`);

  const changesFile = path.join(dir, "page-changes.json");
  if (process.argv.includes("--save")) {
    const saved = nextBaseline(base, now);
    await writeFile(file, JSON.stringify(saved, null, 2) + "\n");
    await writeFile(changesFile, "{}\n");
    console.log(`baseline saved: ${Object.keys(saved).length} pages; page-changes.json cleared`);
  } else {
    const prev = await readFile(changesFile, "utf8").then(JSON.parse, () => ({}));
    const list = pageChanges(base, now, prev);
    await writeFile(changesFile, JSON.stringify(list, null, 2) + "\n");
    for (const [u, c] of Object.entries(list)) console.log(` - RE-CHECK ${c.was} -> ${c.now}  ${u}`);
    console.log(`page-changes.json: ${Object.keys(list).length} page(s); rebuild to show the badge`);
  }
  process.exit(changed.length || none.length ? 1 : 0);
});
